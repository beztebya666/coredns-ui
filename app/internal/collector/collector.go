// Package collector scrapes CoreDNS Prometheus endpoints (:9153) across all
// CoreDNS pods on a fixed interval, aggregates the samples, and keeps a rolling
// in-memory time-series so the UI can render live observability without an
// external Prometheus.
package collector

import (
	"context"
	"fmt"
	"net/http"
	"sort"
	"strconv"
	"sync"
	"time"

	"coredns-ui/internal/k8s"
	"coredns-ui/internal/promparse"
)

// Bucket is one cumulative histogram bucket.
type Bucket struct {
	Le    float64 `json:"le"`
	Count float64 `json:"count"`
}

// Upstream holds per-forwarder counters.
type Upstream struct {
	To       string             `json:"to"`
	Requests float64            `json:"requests"`
	LatSum   float64            `json:"-"`
	LatCount float64            `json:"-"`
	ByRcode  map[string]float64 `json:"byRcode"`
	Failures float64            `json:"failures"`
	AvgMs    float64            `json:"avgMs"`
	Healthy  bool               `json:"healthy"`
}

// Metrics is an aggregated CoreDNS metrics snapshot (cumulative counters).
type Metrics struct {
	Up            bool                 `json:"up"`
	Version       string               `json:"version"`
	RequestsTotal float64              `json:"requestsTotal"`
	ByType        map[string]float64   `json:"byType"`
	ByRcode       map[string]float64   `json:"byRcode"`
	ByProto       map[string]float64   `json:"byProto"`
	ByZone        map[string]float64   `json:"byZone"`
	CacheHits     float64              `json:"cacheHits"`
	CacheMisses   float64              `json:"cacheMisses"`
	CacheReqs     float64              `json:"cacheRequests"`
	CacheEntries  float64              `json:"cacheEntries"`
	ForwardReqs   float64              `json:"forwardRequests"`
	ForwardRcode  map[string]float64   `json:"forwardByRcode"`
	ForwardLatSum float64              `json:"-"`
	ForwardLatCnt float64              `json:"-"`
	DurSum        float64              `json:"durSum"`
	DurCount      float64              `json:"durCount"`
	DurBuckets    []Bucket             `json:"durBuckets"`
	Panics        float64              `json:"panics"`
	MemBytes      float64              `json:"memBytes"`
	Goroutines    float64              `json:"goroutines"`
	CPUSeconds    float64              `json:"cpuSeconds"`
	Upstreams     map[string]*Upstream `json:"upstreams"`
}

func newMetrics() Metrics {
	return Metrics{
		ByType: map[string]float64{}, ByRcode: map[string]float64{},
		ByProto: map[string]float64{}, ByZone: map[string]float64{},
		ForwardRcode: map[string]float64{}, Upstreams: map[string]*Upstream{},
	}
}

// PodMetrics pairs a pod identity with its metrics and scrape metadata.
type PodMetrics struct {
	Name     string  `json:"name"`
	IP       string  `json:"ip"`
	M        Metrics `json:"metrics"`
	ScrapeMs float64 `json:"scrapeMs"`
	Samples  int     `json:"samples"`
	Err      string  `json:"err"`
}

// Snapshot is one scrape cycle.
type Snapshot struct {
	TS   time.Time    `json:"ts"`
	Agg  Metrics      `json:"agg"`
	Pods []PodMetrics `json:"pods"`
}

// Collector periodically scrapes and stores snapshots.
type Collector struct {
	kc        *k8s.Client
	interval  time.Duration
	hc        *http.Client
	mu        sync.RWMutex
	ring      []Snapshot
	maxLen    int
	startedAt time.Time
}

// New creates a collector. interval is the scrape period.
func New(kc *k8s.Client, interval time.Duration) *Collector {
	if interval <= 0 {
		interval = 5 * time.Second
	}
	// keep ~2 hours of history
	maxLen := int((2 * time.Hour) / interval)
	return &Collector{
		kc:        kc,
		interval:  interval,
		hc:        &http.Client{Timeout: 4 * time.Second},
		maxLen:    maxLen,
		startedAt: time.Now(),
	}
}

// Run blocks, scraping until ctx is cancelled.
func (c *Collector) Run(ctx context.Context) {
	c.store(c.scrapeOnce())
	t := time.NewTicker(c.interval)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			c.store(c.scrapeOnce())
		}
	}
}

// Interval exposes the scrape period in seconds.
func (c *Collector) Interval() int { return int(c.interval.Seconds()) }

// StartedAt is the collector start time (process uptime proxy).
func (c *Collector) StartedAt() time.Time { return c.startedAt }

func (c *Collector) store(s Snapshot) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.ring = append(c.ring, s)
	if len(c.ring) > c.maxLen {
		c.ring = c.ring[len(c.ring)-c.maxLen:]
	}
}

// Latest returns the most recent snapshot.
func (c *Collector) Latest() (Snapshot, bool) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	if len(c.ring) == 0 {
		return Snapshot{}, false
	}
	return c.ring[len(c.ring)-1], true
}

// Since returns snapshots within the given window.
func (c *Collector) Since(window time.Duration) []Snapshot {
	c.mu.RLock()
	defer c.mu.RUnlock()
	if len(c.ring) == 0 {
		return nil
	}
	cut := time.Now().Add(-window)
	out := make([]Snapshot, 0, len(c.ring))
	for _, s := range c.ring {
		if s.TS.After(cut) {
			out = append(out, s)
		}
	}
	return out
}

func (c *Collector) scrapeOnce() Snapshot {
	pods, err := c.kc.DNSPods()
	snap := Snapshot{TS: time.Now()}
	if err != nil {
		return snap
	}
	agg := newMetrics()
	for _, p := range pods {
		if p.IP == "" {
			snap.Pods = append(snap.Pods, PodMetrics{Name: p.Name, IP: p.IP, M: newMetrics(), Err: "no pod IP"})
			continue
		}
		m, ms, samples, errStr := c.scrapePod(p.IP)
		snap.Pods = append(snap.Pods, PodMetrics{Name: p.Name, IP: p.IP, M: m, ScrapeMs: ms, Samples: samples, Err: errStr})
		mergeInto(&agg, &m)
	}
	finalizeUpstreams(&agg)
	snap.Agg = agg
	return snap
}

func (c *Collector) scrapePod(ip string) (Metrics, float64, int, string) {
	m := newMetrics()
	url := "http://" + ip + ":9153/metrics"
	start := time.Now()
	resp, err := c.hc.Get(url)
	if err != nil {
		return m, 0, 0, err.Error()
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return m, 0, 0, fmt.Sprintf("HTTP %d", resp.StatusCode)
	}
	samples := promparse.Parse(resp.Body)
	scrapeMs := float64(time.Since(start).Microseconds()) / 1000.0
	ix := promparse.Build(samples)
	m.Up = true

	m.RequestsTotal = ix.Sum("coredns_dns_requests_total")
	m.ByType = ix.SumBy("coredns_dns_requests_total", "type")
	m.ByProto = ix.SumBy("coredns_dns_requests_total", "proto")
	m.ByZone = ix.SumBy("coredns_dns_requests_total", "zone")
	m.ByRcode = ix.SumBy("coredns_dns_responses_total", "rcode")

	m.CacheHits = ix.Sum("coredns_cache_hits_total")
	m.CacheMisses = ix.Sum("coredns_cache_misses_total")
	m.CacheReqs = ix.Sum("coredns_cache_requests_total")
	m.CacheEntries = ix.Sum("coredns_cache_entries")

	m.DurSum = ix.Sum("coredns_dns_request_duration_seconds_sum")
	m.DurCount = ix.Sum("coredns_dns_request_duration_seconds_count")
	m.DurBuckets = collectBuckets(ix, "coredns_dns_request_duration_seconds_bucket")

	m.ForwardReqs = ix.Sum("coredns_forward_requests_total")
	m.ForwardRcode = ix.SumBy("coredns_forward_responses_total", "rcode")
	m.ForwardLatSum = ix.Sum("coredns_forward_request_duration_seconds_sum")
	m.ForwardLatCnt = ix.Sum("coredns_forward_request_duration_seconds_count")

	m.Panics = ix.Sum("coredns_panics_total")
	m.MemBytes = ix.Sum("process_resident_memory_bytes")
	m.Goroutines = ix.Sum("go_goroutines")
	m.CPUSeconds = ix.Sum("process_cpu_seconds_total")
	if s, ok := ix.First("coredns_build_info"); ok {
		m.Version = s.Labels["version"]
	}

	// per-upstream forward stats
	for _, s := range ix["coredns_forward_requests_total"] {
		to := s.Labels["to"]
		up := getUpstream(m.Upstreams, to)
		up.Requests += s.Value
	}
	for _, s := range ix["coredns_forward_responses_total"] {
		up := getUpstream(m.Upstreams, s.Labels["to"])
		up.ByRcode[s.Labels["rcode"]] += s.Value
	}
	for _, s := range ix["coredns_forward_request_duration_seconds_sum"] {
		getUpstream(m.Upstreams, s.Labels["to"]).LatSum += s.Value
	}
	for _, s := range ix["coredns_forward_request_duration_seconds_count"] {
		getUpstream(m.Upstreams, s.Labels["to"]).LatCount += s.Value
	}
	for _, s := range ix["coredns_forward_healthcheck_failures_total"] {
		getUpstream(m.Upstreams, s.Labels["to"]).Failures += s.Value
	}
	for _, up := range m.Upstreams {
		up.Healthy = up.Failures == 0
	}
	return m, scrapeMs, len(samples), ""
}

func getUpstream(m map[string]*Upstream, to string) *Upstream {
	if u, ok := m[to]; ok {
		return u
	}
	u := &Upstream{To: to, ByRcode: map[string]float64{}, Healthy: true}
	m[to] = u
	return u
}

func collectBuckets(ix promparse.Index, name string) []Bucket {
	byLe := map[float64]float64{}
	for _, s := range ix[name] {
		var le float64
		switch s.Labels["le"] {
		case "+Inf":
			le = 1e308
		default:
			le = parseFloat(s.Labels["le"])
		}
		byLe[le] += s.Value
	}
	var out []Bucket
	for le, c := range byLe {
		out = append(out, Bucket{Le: le, Count: c})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Le < out[j].Le })
	return out
}

func parseFloat(s string) float64 {
	f, _ := strconv.ParseFloat(s, 64)
	return f
}

func mergeInto(agg, m *Metrics) {
	if m.Up {
		agg.Up = true
	}
	if agg.Version == "" {
		agg.Version = m.Version
	}
	agg.RequestsTotal += m.RequestsTotal
	addMap(agg.ByType, m.ByType)
	addMap(agg.ByRcode, m.ByRcode)
	addMap(agg.ByProto, m.ByProto)
	addMap(agg.ByZone, m.ByZone)
	addMap(agg.ForwardRcode, m.ForwardRcode)
	agg.CacheHits += m.CacheHits
	agg.CacheMisses += m.CacheMisses
	agg.CacheReqs += m.CacheReqs
	agg.CacheEntries += m.CacheEntries
	agg.ForwardReqs += m.ForwardReqs
	agg.ForwardLatSum += m.ForwardLatSum
	agg.ForwardLatCnt += m.ForwardLatCnt
	agg.DurSum += m.DurSum
	agg.DurCount += m.DurCount
	agg.DurBuckets = mergeBuckets(agg.DurBuckets, m.DurBuckets)
	agg.Panics += m.Panics
	agg.MemBytes += m.MemBytes
	agg.Goroutines += m.Goroutines
	agg.CPUSeconds += m.CPUSeconds
	for to, u := range m.Upstreams {
		a := getUpstream(agg.Upstreams, to)
		a.Requests += u.Requests
		a.LatSum += u.LatSum
		a.LatCount += u.LatCount
		a.Failures += u.Failures
		addMap(a.ByRcode, u.ByRcode)
		a.Healthy = a.Failures == 0
	}
}

func finalizeUpstreams(agg *Metrics) {
	for _, u := range agg.Upstreams {
		if u.LatCount > 0 {
			u.AvgMs = (u.LatSum / u.LatCount) * 1000
		}
	}
}

func addMap(dst, src map[string]float64) {
	for k, v := range src {
		dst[k] += v
	}
}

func mergeBuckets(a, b []Bucket) []Bucket {
	if len(a) == 0 {
		return append([]Bucket(nil), b...)
	}
	m := map[float64]float64{}
	for _, x := range a {
		m[x.Le] += x.Count
	}
	for _, x := range b {
		m[x.Le] += x.Count
	}
	var out []Bucket
	for le, c := range m {
		out = append(out, Bucket{Le: le, Count: c})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Le < out[j].Le })
	return out
}

// Quantile estimates a histogram quantile (0..1) in seconds from cumulative buckets.
func Quantile(buckets []Bucket, q float64) float64 {
	if len(buckets) == 0 {
		return 0
	}
	total := buckets[len(buckets)-1].Count
	if total == 0 {
		return 0
	}
	rank := q * total
	prevLe, prevCount := 0.0, 0.0
	for _, b := range buckets {
		if b.Count >= rank {
			le := b.Le
			if le > 1e300 { // +Inf bucket: fall back to previous finite le
				return prevLe
			}
			if b.Count == prevCount {
				return le
			}
			// linear interpolation within the bucket
			frac := (rank - prevCount) / (b.Count - prevCount)
			return prevLe + frac*(le-prevLe)
		}
		prevLe, prevCount = b.Le, b.Count
	}
	return prevLe
}
