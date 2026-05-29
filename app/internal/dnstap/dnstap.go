// Package dnstap runs a TCP dnstap collector: CoreDNS streams every query/response
// to coredns-ui, which decodes it and aggregates per-namespace / per-service /
// per-client / per-name traffic and latency. This is what powers the deep
// "trace" observability that Prometheus metrics (aggregate-only) cannot provide.
package dnstap

import (
	"net"
	"os"
	"sort"
	"strings"
	"sync"
	"time"

	dnstap "github.com/dnstap/golang-dnstap"
	"github.com/miekg/dns"
	"google.golang.org/protobuf/proto"
)

// Event is one observed client response.
type Event struct {
	TS         time.Time `json:"-"`
	TSMs       int64     `json:"ts"`
	Client     string    `json:"client"`
	ClientName string    `json:"clientName,omitempty"` // resolved by the API layer
	ClientNs   string    `json:"clientNs,omitempty"`
	Name       string    `json:"name"`
	QType      string    `json:"qtype"`
	Rcode      string    `json:"rcode"`
	LatencyMs  float64   `json:"latencyMs"`
	Answers    int       `json:"answers"`
	Namespace  string    `json:"namespace"`
	Service    string    `json:"service"`
	Proto      string    `json:"proto"`
	Source     string    `json:"source"` // local | cache | forward
}

type stat struct {
	Count   int64
	LatSum  float64
	Errors  int64 // non-NOERROR
	NX      int64
}

// Aggregator holds the rolling dnstap state.
type Aggregator struct {
	mu        sync.RWMutex
	ring      []Event
	capn      int
	total     int64
	lastEvent time.Time
	conns     int
	startedAt time.Time

	byNs     map[string]*stat
	bySvc    map[string]*stat
	byClient map[string]*stat
	byName   map[string]*stat
	byRcode  map[string]int64
	byType   map[string]int64
	bySource map[string]int64
	latBkt   []int64            // global counts per LatBounds bucket
	nsLat    map[string][]int64 // per-namespace latency buckets (heatmap)

	fwd map[string]int64 // name|qtype -> unixNano of last FORWARDER_QUERY (handle goroutine only)
}

// LatBounds are the latency histogram upper bounds in milliseconds.
var LatBounds = []float64{0.1, 0.25, 0.5, 1, 2, 5, 10, 25, 50, 100, 250, 500, 1000}

const mapCap = 20000

func NewAggregator() *Aggregator {
	return &Aggregator{
		capn:      5000,
		startedAt: time.Now(),
		byNs:      map[string]*stat{},
		bySvc:     map[string]*stat{},
		byClient:  map[string]*stat{},
		byName:    map[string]*stat{},
		byRcode:   map[string]int64{},
		byType:    map[string]int64{},
		bySource:  map[string]int64{},
		latBkt:    make([]int64, len(LatBounds)+1),
		nsLat:     map[string][]int64{},
		fwd:       map[string]int64{},
	}
}

func bump(m map[string]*stat, k string, lat float64, rcode string) {
	if k == "" {
		return
	}
	s := m[k]
	if s == nil {
		if len(m) >= mapCap {
			return
		}
		s = &stat{}
		m[k] = s
	}
	s.Count++
	s.LatSum += lat
	if rcode != "NOERROR" {
		s.Errors++
	}
	if rcode == "NXDOMAIN" {
		s.NX++
	}
}

// Add records an event.
func (a *Aggregator) Add(e Event) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.total++
	a.lastEvent = e.TS
	a.ring = append(a.ring, e)
	if len(a.ring) > a.capn {
		a.ring = a.ring[len(a.ring)-a.capn:]
	}
	bump(a.byNs, e.Namespace, e.LatencyMs, e.Rcode)
	bump(a.bySvc, nsSvcKey(e), e.LatencyMs, e.Rcode)
	bump(a.byClient, e.Client, e.LatencyMs, e.Rcode)
	bump(a.byName, e.Name, e.LatencyMs, e.Rcode)
	a.byRcode[e.Rcode]++
	a.byType[e.QType]++
	a.bySource[e.Source]++
	a.latBkt[latIndex(e.LatencyMs)]++
	if e.Namespace != "" {
		b := a.nsLat[e.Namespace]
		if b == nil && len(a.nsLat) < mapCap {
			b = make([]int64, len(LatBounds)+1)
			a.nsLat[e.Namespace] = b
		}
		if b != nil {
			b[latIndex(e.LatencyMs)]++
		}
	}
}

func nsSvcKey(e Event) string {
	if e.Service == "" {
		return ""
	}
	return e.Service + "." + e.Namespace
}

// AddLog records an event parsed from the CoreDNS `log` plugin (the log-plugin
// tracer). Unlike dnstap it can't tell cache vs forward, so source is only
// "local" for cluster zones; answer count is unknown.
func (a *Aggregator) AddLog(client, name, qtype, rcode, proto string, latencyMs float64) {
	ev := Event{TS: time.Now(), Client: client, Name: name, QType: qtype, Rcode: rcode, Proto: proto, LatencyMs: latencyMs}
	ev.Namespace, ev.Service = parseK8s(name)
	n := strings.TrimSuffix(strings.ToLower(name), ".")
	if strings.HasSuffix(n, "cluster.local") || strings.HasSuffix(n, "in-addr.arpa") || strings.HasSuffix(n, "ip6.arpa") {
		ev.Source = "local"
	}
	a.Add(ev)
}

func latIndex(ms float64) int {
	for i, b := range LatBounds {
		if ms <= b {
			return i
		}
	}
	return len(LatBounds)
}

func (a *Aggregator) ConnDelta(d int) {
	a.mu.Lock()
	a.conns += d
	if a.conns < 0 {
		a.conns = 0
	}
	a.mu.Unlock()
}

// Status reports collector liveness.
func (a *Aggregator) Status() map[string]interface{} {
	a.mu.RLock()
	defer a.mu.RUnlock()
	recvAge := -1.0
	if !a.lastEvent.IsZero() {
		recvAge = time.Since(a.lastEvent).Seconds()
	}
	return map[string]interface{}{
		"connections":     a.conns,
		"totalEvents":     a.total,
		"lastEventAgeSec": recvAge,
		"receiving":       !a.lastEvent.IsZero() && time.Since(a.lastEvent) < 30*time.Second,
		"uptimeSec":       int64(time.Since(a.startedAt).Seconds()),
		"buffered":        len(a.ring),
		"capacity":        a.capn,
	}
}

// SetCapacity resizes the in-memory ring (retention = last N events).
func (a *Aggregator) SetCapacity(n int) {
	if n < 100 {
		n = 100
	}
	if n > 200000 {
		n = 200000
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	a.capn = n
	if len(a.ring) > n {
		a.ring = append([]Event(nil), a.ring[len(a.ring)-n:]...)
	}
}

// Clear drops all buffered events and resets aggregate counters (fresh start).
func (a *Aggregator) Clear() {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.ring = nil
	a.total = 0
	a.lastEvent = time.Time{}
	a.byNs = map[string]*stat{}
	a.bySvc = map[string]*stat{}
	a.byClient = map[string]*stat{}
	a.byName = map[string]*stat{}
	a.byRcode = map[string]int64{}
	a.byType = map[string]int64{}
	a.bySource = map[string]int64{}
	a.latBkt = make([]int64, len(LatBounds)+1)
	a.nsLat = map[string][]int64{}
}

// Live returns the most recent events, newest first, filtered.
func (a *Aggregator) Live(limit int, ns, rcode, source, q string) []Event {
	a.mu.RLock()
	defer a.mu.RUnlock()
	if limit <= 0 || limit > 2000 {
		limit = 200
	}
	q = strings.ToLower(q)
	out := []Event{}
	for i := len(a.ring) - 1; i >= 0 && len(out) < limit; i-- {
		e := a.ring[i]
		if ns != "" && e.Namespace != ns {
			continue
		}
		if rcode != "" && e.Rcode != rcode {
			continue
		}
		if source != "" && e.Source != source {
			continue
		}
		if q != "" && !strings.Contains(strings.ToLower(e.Name), q) && !strings.Contains(e.Client, q) {
			continue
		}
		e.TSMs = e.TS.UnixMilli()
		out = append(out, e)
	}
	return out
}

type Row struct {
	Key    string  `json:"key"`
	Count  int64   `json:"count"`
	AvgMs  float64 `json:"avgMs"`
	Errors int64   `json:"errors"`
	NX     int64   `json:"nx"`
}

func topRows(m map[string]*stat, n int) []Row {
	rows := make([]Row, 0, len(m))
	for k, s := range m {
		avg := 0.0
		if s.Count > 0 {
			avg = s.LatSum / float64(s.Count)
		}
		rows = append(rows, Row{k, s.Count, avg, s.Errors, s.NX})
	}
	sort.Slice(rows, func(i, j int) bool { return rows[i].Count > rows[j].Count })
	if len(rows) > n {
		rows = rows[:n]
	}
	return rows
}

// Stats returns aggregated breakdowns.
func (a *Aggregator) Stats() map[string]interface{} {
	a.mu.RLock()
	defer a.mu.RUnlock()
	bounds := make([]interface{}, len(LatBounds)+1)
	for i, b := range LatBounds {
		bounds[i] = b
	}
	bounds[len(LatBounds)] = "+Inf"
	lat := make([]int64, len(a.latBkt))
	copy(lat, a.latBkt)
	// heatmap: top namespaces x latency buckets
	topNs := topRows(a.byNs, 14)
	hmNames := make([]string, 0, len(topNs))
	hmRows := make([][]int64, 0, len(topNs))
	for _, r := range topNs {
		hmNames = append(hmNames, r.Key)
		row := a.nsLat[r.Key]
		cp := make([]int64, len(LatBounds)+1)
		if row != nil {
			copy(cp, row)
		}
		hmRows = append(hmRows, cp)
	}
	return map[string]interface{}{
		"total":          a.total,
		"byNamespace":    topRows(a.byNs, 50),
		"byService":      topRows(a.bySvc, 50),
		"byClient":       topRows(a.byClient, 50),
		"byName":         topRows(a.byName, 50),
		"byRcode":        a.byRcode,
		"byType":         a.byType,
		"bySource":       a.bySource,
		"latencyBounds":  bounds,
		"latencyBuckets": lat,
		"heatmap":        map[string]interface{}{"namespaces": hmNames, "bounds": bounds, "rows": hmRows},
	}
}

// NameProblem describes a name that frequently fails to resolve.
type NameProblem struct {
	Name    string `json:"name"`
	Count   int64  `json:"count"`  // occurrences of the problem rcode
	Total   int64  `json:"total"`  // total queries seen for this name
	Sample  string `json:"sample"` // a recent client that asked (resolved by API layer)
}

// Analytics derives higher-order insight from the in-memory ring: search-path
// efficiency (how many attempts each lookup really costs and how many are wasted
// on NXDOMAIN search-domain misses), IPv6 (AAAA) overhead, and the names that
// most often fail to resolve. This is the kind of "why is DNS slow / noisy"
// answer aggregate Prometheus counters can't give.
func (a *Aggregator) Analytics() map[string]interface{} {
	a.mu.RLock()
	defer a.mu.RUnlock()

	// Segment the whole ring into individual resolutions, same rule as Trace:
	// one getaddrinfo() fires its search-path walk within a few ms per (client,
	// first-label); a >300ms gap (or a key change) starts a new resolution.
	const gap = 300 * time.Millisecond
	type seg struct {
		attempts int
		sawNX    bool
		resolved bool
	}
	var segs []*seg
	lastIdx := map[string]int{}
	lastTS := map[string]time.Time{}

	// problem-name accumulators
	type np struct {
		total, nx, servfail int64
		sample              string
	}
	names := map[string]*np{}

	var aaaaTotal, aaaaWaste int64

	for _, e := range a.ring {
		key := e.Client + "|" + firstLabel(e.Name)
		idx, ok := lastIdx[key]
		if !ok || e.TS.Sub(lastTS[key]) > gap {
			segs = append(segs, &seg{})
			idx = len(segs) - 1
			lastIdx[key] = idx
		}
		s := segs[idx]
		s.attempts++
		if e.Rcode == "NXDOMAIN" {
			s.sawNX = true
		}
		if e.Rcode == "NOERROR" && e.Answers > 0 {
			s.resolved = true
		}
		lastTS[key] = e.TS

		// AAAA (IPv6) overhead: AAAA lookups that yield no usable address.
		if e.QType == "AAAA" {
			aaaaTotal++
			if e.Rcode != "NOERROR" || e.Answers == 0 {
				aaaaWaste++
			}
		}

		// problem names (per fully-qualified name)
		if e.Name != "" {
			p := names[e.Name]
			if p == nil {
				if len(names) >= mapCap {
					continue
				}
				p = &np{}
				names[e.Name] = p
			}
			p.total++
			if e.Rcode == "NXDOMAIN" {
				p.nx++
			} else if e.Rcode == "SERVFAIL" {
				p.servfail++
			}
			if e.Client != "" {
				p.sample = e.Client
			}
		}
	}

	resolutions := len(segs)
	var sumAttempts, withMiss, unresolved int64
	for _, s := range segs {
		sumAttempts += int64(s.attempts)
		if s.sawNX {
			withMiss++
		}
		if !s.resolved {
			unresolved++
		}
	}
	avgAttempts := 0.0
	if resolutions > 0 {
		avgAttempts = float64(sumAttempts) / float64(resolutions)
	}
	// "wasted" lookups = NXDOMAIN attempts that were part of a resolution that
	// nonetheless succeeded (pure search-domain overhead).
	wasted := sumAttempts - int64(resolutions) // every attempt beyond the first in a resolution is overhead

	mkProblems := func(pick func(*np) int64) []NameProblem {
		rows := make([]NameProblem, 0, len(names))
		for n, p := range names {
			if pick(p) == 0 {
				continue
			}
			rows = append(rows, NameProblem{Name: n, Count: pick(p), Total: p.total, Sample: p.sample})
		}
		sort.Slice(rows, func(i, j int) bool { return rows[i].Count > rows[j].Count })
		if len(rows) > 15 {
			rows = rows[:15]
		}
		return rows
	}

	aaaaPct := 0.0
	if aaaaTotal > 0 {
		aaaaPct = float64(aaaaWaste) / float64(aaaaTotal) * 100
	}
	missPct := 0.0
	if resolutions > 0 {
		missPct = float64(withMiss) / float64(resolutions) * 100
	}

	return map[string]interface{}{
		"sampleEvents": len(a.ring),
		"searchPath": map[string]interface{}{
			"resolutions":        resolutions,
			"totalAttempts":      sumAttempts,
			"avgAttempts":        avgAttempts,
			"wastedLookups":      wasted,
			"resolutionsWithMiss": withMiss,
			"missPct":            missPct,
			"unresolved":         unresolved,
		},
		"aaaa": map[string]interface{}{
			"total": aaaaTotal, "waste": aaaaWaste, "wastePct": aaaaPct,
		},
		"nxdomainNames": mkProblems(func(p *np) int64 { return p.nx }),
		"servfailNames": mkProblems(func(p *np) int64 { return p.servfail }),
	}
}

// Trace reconstructs the resolver search-path walk for a client and/or base name.
// It groups recent events by (client, first-label) ordered by time, so you can
// see the sequence of attempted FQDNs (the NXDOMAIN walk) until one resolved.
func (a *Aggregator) Trace(client, name string, limit int) []map[string]interface{} {
	a.mu.RLock()
	defer a.mu.RUnlock()
	if limit <= 0 || limit > 200 {
		limit = 40
	}
	base := firstLabel(name)
	// Collect matching events in time order.
	var matched []Event
	for _, e := range a.ring {
		if client != "" && e.Client != client {
			continue
		}
		if base != "" && firstLabel(e.Name) != base {
			continue
		}
		matched = append(matched, e)
	}
	// Segment into individual resolutions: one getaddrinfo call fires its whole
	// search-path walk (A+AAAA across search domains) within a few ms; the app
	// then pauses. So a time gap (or a client/base change) starts a new trace.
	const gap = 300 * time.Millisecond
	var segs [][]Event
	for _, e := range matched {
		if n := len(segs); n > 0 {
			last := segs[n-1]
			p := last[len(last)-1]
			if e.Client == p.Client && firstLabel(e.Name) == firstLabel(p.Name) && e.TS.Sub(p.TS) <= gap {
				segs[n-1] = append(last, e)
				continue
			}
		}
		segs = append(segs, []Event{e})
	}
	// newest resolution first
	out := []map[string]interface{}{}
	for i := len(segs) - 1; i >= 0 && len(out) < limit; i-- {
		ev := segs[i]
		hops := make([]map[string]interface{}, 0, len(ev))
		var totalMs float64
		resolvedAt := -1
		for hi, e := range ev {
			hops = append(hops, map[string]interface{}{
				"name": e.Name, "rcode": e.Rcode, "latencyMs": e.LatencyMs, "answers": e.Answers,
				"ts": e.TS.UnixMilli(), "source": e.Source, "qtype": e.QType,
			})
			totalMs += e.LatencyMs
			if resolvedAt < 0 && e.Rcode == "NOERROR" && e.Answers > 0 {
				resolvedAt = hi
			}
		}
		out = append(out, map[string]interface{}{
			"client": ev[0].Client, "base": firstLabel(ev[0].Name), "hops": hops,
			"attempts": len(hops), "totalMs": totalMs, "resolvedAt": resolvedAt,
			"ts": ev[0].TS.UnixMilli(),
		})
	}
	return out
}

func firstLabel(name string) string {
	n := strings.TrimSuffix(strings.ToLower(strings.TrimSpace(name)), ".")
	if n == "" {
		return ""
	}
	if i := strings.IndexByte(n, '.'); i >= 0 {
		return n[:i]
	}
	return n
}

// parseK8s derives (namespace, service) from a cluster DNS name.
func parseK8s(name string) (ns, svc string) {
	n := strings.TrimSuffix(strings.ToLower(name), ".")
	switch {
	case strings.HasSuffix(n, ".svc.cluster.local"):
		p := strings.Split(strings.TrimSuffix(n, ".svc.cluster.local"), ".")
		if len(p) >= 2 {
			ns = p[len(p)-1]
			svc = p[len(p)-2]
		} else if len(p) == 1 {
			ns = p[0]
		}
	case strings.HasSuffix(n, ".pod.cluster.local"):
		p := strings.Split(strings.TrimSuffix(n, ".pod.cluster.local"), ".")
		if len(p) >= 1 {
			ns = p[len(p)-1]
		}
	}
	return
}

// Serve listens for dnstap connections (unix socket or TCP) and feeds events
// into the aggregator. A path / "unix://" addr uses a unix socket (works with
// CoreDNS 1.8.6, which lacks tcp:// dnstap); otherwise TCP.
func (a *Aggregator) Serve(addr string) error {
	network, path := "tcp", addr
	if strings.HasPrefix(addr, "unix://") {
		network, path = "unix", strings.TrimPrefix(addr, "unix://")
	} else if strings.HasPrefix(addr, "/") {
		network, path = "unix", addr
	}
	if network == "unix" {
		_ = os.Remove(path)
	}
	l, err := net.Listen(network, path)
	if err != nil {
		return err
	}
	if network == "unix" {
		_ = os.Chmod(path, 0o777) // allow the CoreDNS pod (different uid) to connect
	}
	in := dnstap.NewFrameStreamSockInput(l)
	out := make(chan []byte, 256)
	go in.ReadInto(out)
	for frame := range out {
		dt := &dnstap.Dnstap{}
		if err := proto.Unmarshal(frame, dt); err != nil {
			continue
		}
		a.handle(dt)
	}
	return nil
}

func (a *Aggregator) handle(dt *dnstap.Dnstap) {
	m := dt.GetMessage()
	if m == nil {
		return
	}
	// Track upstream forwards so we can classify each client response as
	// served-from-cache vs forwarded-upstream. (handle runs on a single goroutine.)
	if m.GetType() == dnstap.Message_FORWARDER_QUERY {
		if w := m.GetQueryMessage(); len(w) > 0 {
			fm := new(dns.Msg)
			if fm.Unpack(w) == nil && len(fm.Question) > 0 {
				k := strings.ToLower(fm.Question[0].Name) + "|" + dns.TypeToString[fm.Question[0].Qtype]
				a.fwd[k] = time.Now().UnixNano()
				if len(a.fwd) > mapCap {
					cutoff := time.Now().Add(-10 * time.Second).UnixNano()
					for kk, v := range a.fwd {
						if v < cutoff {
							delete(a.fwd, kk)
						}
					}
				}
			}
		}
		return
	}
	// We aggregate on client responses: they carry client addr, the answer, and
	// both query & response timestamps (latency).
	if m.GetType() != dnstap.Message_CLIENT_RESPONSE {
		return
	}
	wire := m.GetResponseMessage()
	if len(wire) == 0 {
		return
	}
	msg := new(dns.Msg)
	if err := msg.Unpack(wire); err != nil {
		return
	}
	var ev Event
	ev.TS = time.Unix(int64(m.GetResponseTimeSec()), int64(m.GetResponseTimeNsec()))
	if ev.TS.IsZero() || m.GetResponseTimeSec() == 0 {
		ev.TS = time.Now()
	}
	// latency = response - query
	if m.GetQueryTimeSec() > 0 {
		qt := time.Unix(int64(m.GetQueryTimeSec()), int64(m.GetQueryTimeNsec()))
		ev.LatencyMs = float64(ev.TS.Sub(qt).Microseconds()) / 1000.0
		if ev.LatencyMs < 0 {
			ev.LatencyMs = 0
		}
	}
	if ip := net.IP(m.GetQueryAddress()); len(ip) > 0 {
		ev.Client = ip.String()
	}
	ev.Rcode = dns.RcodeToString[msg.Rcode]
	ev.Answers = len(msg.Answer)
	if len(msg.Question) > 0 {
		ev.Name = msg.Question[0].Name
		ev.QType = dns.TypeToString[msg.Question[0].Qtype]
	}
	switch m.GetSocketProtocol() {
	case dnstap.SocketProtocol_TCP:
		ev.Proto = "tcp"
	default:
		ev.Proto = "udp"
	}
	ev.Namespace, ev.Service = parseK8s(ev.Name)
	ev.Source = a.classify(ev.Name, ev.QType)
	a.Add(ev)
}

// classify decides whether a response was answered locally (cluster zones),
// served from cache, or forwarded upstream (cache miss).
func (a *Aggregator) classify(name, qtype string) string {
	n := strings.TrimSuffix(strings.ToLower(name), ".")
	if strings.HasSuffix(n, "cluster.local") || strings.HasSuffix(n, "in-addr.arpa") || strings.HasSuffix(n, "ip6.arpa") {
		return "local"
	}
	k := strings.ToLower(name) + "|" + qtype
	if ts, ok := a.fwd[k]; ok {
		delete(a.fwd, k)
		if time.Since(time.Unix(0, ts)) < 5*time.Second {
			return "forward"
		}
	}
	return "cache"
}
