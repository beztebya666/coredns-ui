// Package api exposes the coredns-ui REST API and serves the embedded SPA.
package api

import (
	"encoding/json"
	"io/fs"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"coredns-ui/internal/collector"
	"coredns-ui/internal/corefile"
	"coredns-ui/internal/dnsq"
	"coredns-ui/internal/dnstap"
	"coredns-ui/internal/k8s"
	"coredns-ui/internal/logtap"
	"coredns-ui/internal/promql"
)

// Server holds dependencies for the HTTP API.
type Server struct {
	KC  *k8s.Client
	Col *collector.Collector
	Web fs.FS
	Agg *dnstap.Aggregator
	Log *logtap.Streamer

	PromURL string
	promMu  sync.Mutex
	prom    *promql.Client

	cache apiCache

	clusterMu   sync.Mutex
	clusterData k8s.ClusterInfo
	clusterAt   time.Time

	ipMu  sync.Mutex
	ipIdx map[string]k8s.EndpointRef
	ipAt  time.Time
}

// Handler builds the full HTTP handler (API + static SPA).
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("/api/health", s.health)
	mux.HandleFunc("/api/overview", s.overview)
	mux.HandleFunc("/api/timeseries", s.timeseries)
	mux.HandleFunc("/api/metrics", s.metrics)
	mux.HandleFunc("/api/cluster", s.cluster)
	mux.HandleFunc("/api/corefile", s.corefile)
	mux.HandleFunc("/api/corefile/history", s.history)
	mux.HandleFunc("/api/corefile/rollback", s.rollback)
	mux.HandleFunc("/api/corefile/validate", s.validate)
	mux.HandleFunc("/api/zones", s.zones)
	mux.HandleFunc("/api/pods", s.pods)
	mux.HandleFunc("/api/pods/logs", s.podLogs)
	mux.HandleFunc("/api/scale", s.scale)
	mux.HandleFunc("/api/restart", s.restart)
	mux.HandleFunc("/api/query", s.query)
	mux.HandleFunc("/api/querytypes", s.queryTypes)
	mux.HandleFunc("/api/events", s.events)
	mux.HandleFunc("/api/namespaces", s.namespaces)
	mux.HandleFunc("/api/namespaces/stats", s.namespaceStats)
	mux.HandleFunc("/api/services", s.services)
	mux.HandleFunc("/api/monitoring", s.monitoring)
	mux.HandleFunc("/api/datasources", s.datasources)
	mux.HandleFunc("/api/datasources/prometheus", s.setPrometheus)
	mux.HandleFunc("/api/prometheus/reconcile", s.reconcile)
	mux.HandleFunc("/api/prometheus/query", s.promQuery)
	mux.HandleFunc("/api/dns/status", s.dnsStatus)
	mux.HandleFunc("/api/dns/live", s.dnsLive)
	mux.HandleFunc("/api/dns/stats", s.dnsStats)
	mux.HandleFunc("/api/dns/trace", s.dnsTrace)
	mux.HandleFunc("/api/dns/enable", s.dnsEnable)
	mux.HandleFunc("/api/dns/disable", s.dnsDisable)
	mux.HandleFunc("/api/dns/clear", s.dnsClear)
	mux.HandleFunc("/api/dns/buffer", s.dnsBuffer)
	mux.HandleFunc("/api/dns/source", s.dnsSource)
	mux.HandleFunc("/api/dns/analytics", s.dnsAnalytics)
	mux.HandleFunc("/api/nodelocal", s.nodeLocal)
	mux.HandleFunc("/api/pods/detail", s.podDetail)
	mux.HandleFunc("/api/corefile/doctor", s.corefileDoctor)
	mux.HandleFunc("/api/export", s.exportBundle)
	mux.HandleFunc("/api/alerts", s.alerts)
	mux.HandleFunc("/api/alerts/config", s.alertsConfig)
	mux.HandleFunc("/api/blocklist", s.blocklist)
	mux.HandleFunc("/api/prometheus/saved", s.savedQueries)
	mux.HandleFunc("/api/resolver", s.resolver)

	static := http.FileServer(http.FS(s.Web))
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		// SPA fallback: serve index.html for non-asset, non-api routes
		p := strings.TrimPrefix(r.URL.Path, "/")
		if p == "" {
			p = "index.html"
		}
		if _, err := fs.Stat(s.Web, p); err != nil {
			b, rerr := fs.ReadFile(s.Web, "index.html")
			if rerr != nil {
				http.Error(w, "index.html not found", 500)
				return
			}
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			_, _ = w.Write(b)
			return
		}
		static.ServeHTTP(w, r)
	})
	return logMiddleware(mux)
}

// ---------- helpers ----------

func writeJSON(w http.ResponseWriter, code int, v interface{}) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func fail(w http.ResponseWriter, code int, msg string) {
	writeJSON(w, code, map[string]string{"error": msg})
}

func logMiddleware(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h.ServeHTTP(w, r)
	})
}

func rate(v0, v1, dt float64) float64 {
	if dt <= 0 || v1 < v0 {
		return 0
	}
	return (v1 - v0) / dt
}

// pair returns the two most recent snapshots (older, newer, ok).
func (s *Server) pair() (collector.Snapshot, collector.Snapshot, bool) {
	snaps := s.Col.Since(60 * time.Second)
	if len(snaps) < 2 {
		return collector.Snapshot{}, collector.Snapshot{}, false
	}
	return snaps[len(snaps)-2], snaps[len(snaps)-1], true
}

func (s *Server) clusterCached() k8s.ClusterInfo {
	s.clusterMu.Lock()
	defer s.clusterMu.Unlock()
	if time.Since(s.clusterAt) < 60*time.Second && s.clusterAt.Unix() > 0 {
		return s.clusterData
	}
	ci, err := s.KC.Cluster()
	if err == nil {
		s.clusterData = ci
		s.clusterAt = time.Now()
	}
	return s.clusterData
}

// ---------- handlers ----------

func (s *Server) health(w http.ResponseWriter, r *http.Request) {
	latest, ok := s.Col.Latest()
	writeJSON(w, 200, map[string]interface{}{
		"ok":              true,
		"collectorUp":     ok,
		"coreDnsUp":       ok && latest.Agg.Up,
		"scrapeInterval":  s.Col.Interval(),
		"uptimeSeconds":   int64(time.Since(s.Col.StartedAt()).Seconds()),
	})
}

func (s *Server) overview(w http.ResponseWriter, r *http.Request) {
	latest, ok := s.Col.Latest()
	out := map[string]interface{}{}
	desired, ready, avail := s.cachedDeployment()
	pods := s.cachedDNSPods()
	var restarts int32
	healthy := 0
	for _, p := range pods {
		restarts += p.Restarts
		if p.Ready {
			healthy++
		}
	}
	cd := map[string]interface{}{
		"version": latest.Agg.Version, "desiredReplicas": desired,
		"readyReplicas": ready, "availableReplicas": avail,
		"pods": len(pods), "healthyPods": healthy, "restarts": restarts,
	}
	out["coredns"] = cd

	rates := map[string]float64{}
	lat := map[string]float64{}
	cache := map[string]float64{}
	totals := map[string]float64{}
	proc := map[string]float64{}
	if ok {
		a := latest.Agg
		// lifetime percentiles from histogram
		lat["p50ms"] = collector.Quantile(a.DurBuckets, 0.50) * 1000
		lat["p90ms"] = collector.Quantile(a.DurBuckets, 0.90) * 1000
		lat["p99ms"] = collector.Quantile(a.DurBuckets, 0.99) * 1000
		if a.DurCount > 0 {
			lat["avgMs"] = (a.DurSum / a.DurCount) * 1000
		}
		cache["entries"] = a.CacheEntries
		cache["hits"] = a.CacheHits
		cache["misses"] = a.CacheMisses
		if a.CacheHits+a.CacheMisses > 0 {
			cache["hitRatioLifetime"] = a.CacheHits / (a.CacheHits + a.CacheMisses)
		}
		totals["requests"] = a.RequestsTotal
		totals["panics"] = a.Panics
		proc["memBytes"] = a.MemBytes
		proc["goroutines"] = a.Goroutines
		proc["cpuSeconds"] = a.CPUSeconds
	}
	if s0, s1, ok2 := s.pair(); ok2 {
		dt := s1.TS.Sub(s0.TS).Seconds()
		a0, a1 := s0.Agg, s1.Agg
		rates["qps"] = rate(a0.RequestsTotal, a1.RequestsTotal, dt)
		rates["noerrorQps"] = rate(a0.ByRcode["NOERROR"], a1.ByRcode["NOERROR"], dt)
		rates["nxdomainQps"] = rate(a0.ByRcode["NXDOMAIN"], a1.ByRcode["NXDOMAIN"], dt)
		rates["servfailQps"] = rate(a0.ByRcode["SERVFAIL"], a1.ByRcode["SERVFAIL"], dt)
		rates["forwardQps"] = rate(a0.ForwardReqs, a1.ForwardReqs, dt)
		dHits := a1.CacheHits - a0.CacheHits
		dMiss := a1.CacheMisses - a0.CacheMisses
		if dHits >= 0 && dMiss >= 0 && dHits+dMiss > 0 {
			rates["cacheHitRatio"] = dHits / (dHits + dMiss)
		} else {
			rates["cacheHitRatio"] = cache["hitRatioLifetime"]
		}
		dSum := a1.DurSum - a0.DurSum
		dCnt := a1.DurCount - a0.DurCount
		if dCnt > 0 && dSum >= 0 {
			rates["liveAvgLatencyMs"] = (dSum / dCnt) * 1000
		}
	}
	out["rates"] = rates
	out["latency"] = lat
	out["cache"] = cache
	out["totals"] = totals
	out["process"] = proc

	ci := s.clusterCached()
	out["cluster"] = ci
	out["scrapeIntervalSec"] = s.Col.Interval()
	out["collectorUptimeSec"] = int64(time.Since(s.Col.StartedAt()).Seconds())
	writeJSON(w, 200, out)
}

func (s *Server) timeseries(w http.ResponseWriter, r *http.Request) {
	window := 15 * time.Minute
	if q := r.URL.Query().Get("range"); q != "" {
		if d, err := time.ParseDuration(q); err == nil && d > 0 && d <= 2*time.Hour {
			window = d
		}
	}
	snaps := s.Col.Since(window)
	n := len(snaps)
	ts := make([]int64, 0, n)
	qps := make([]float64, 0, n)
	noerr := make([]float64, 0, n)
	nx := make([]float64, 0, n)
	servfail := make([]float64, 0, n)
	fwd := make([]float64, 0, n)
	avgLat := make([]float64, 0, n)
	hit := make([]float64, 0, n)
	mem := make([]float64, 0, n)
	gor := make([]float64, 0, n)
	entries := make([]float64, 0, n)
	for i := 1; i < n; i++ {
		a0, a1 := snaps[i-1].Agg, snaps[i].Agg
		dt := snaps[i].TS.Sub(snaps[i-1].TS).Seconds()
		ts = append(ts, snaps[i].TS.UnixMilli())
		qps = append(qps, rate(a0.RequestsTotal, a1.RequestsTotal, dt))
		noerr = append(noerr, rate(a0.ByRcode["NOERROR"], a1.ByRcode["NOERROR"], dt))
		nx = append(nx, rate(a0.ByRcode["NXDOMAIN"], a1.ByRcode["NXDOMAIN"], dt))
		servfail = append(servfail, rate(a0.ByRcode["SERVFAIL"], a1.ByRcode["SERVFAIL"], dt))
		fwd = append(fwd, rate(a0.ForwardReqs, a1.ForwardReqs, dt))
		dSum, dCnt := a1.DurSum-a0.DurSum, a1.DurCount-a0.DurCount
		if dCnt > 0 && dSum >= 0 {
			avgLat = append(avgLat, (dSum/dCnt)*1000)
		} else {
			avgLat = append(avgLat, 0)
		}
		dH, dM := a1.CacheHits-a0.CacheHits, a1.CacheMisses-a0.CacheMisses
		if dH >= 0 && dM >= 0 && dH+dM > 0 {
			hit = append(hit, dH/(dH+dM)*100)
		} else {
			hit = append(hit, 0)
		}
		mem = append(mem, a1.MemBytes)
		gor = append(gor, a1.Goroutines)
		entries = append(entries, a1.CacheEntries)
	}
	writeJSON(w, 200, map[string]interface{}{
		"intervalSec": s.Col.Interval(),
		"ts":          ts,
		"series": map[string][]float64{
			"qps": qps, "noerrorQps": noerr, "nxdomainQps": nx, "servfailQps": servfail,
			"forwardQps": fwd, "avgLatencyMs": avgLat, "cacheHitPct": hit,
			"memBytes": mem, "goroutines": gor, "cacheEntries": entries,
		},
	})
}

func (s *Server) metrics(w http.ResponseWriter, r *http.Request) {
	latest, ok := s.Col.Latest()
	if !ok {
		fail(w, 503, "no metrics collected yet")
		return
	}
	a := latest.Agg
	hist := map[string]interface{}{
		"buckets": a.DurBuckets, "sum": a.DurSum, "count": a.DurCount,
		"p50": collector.Quantile(a.DurBuckets, 0.50),
		"p90": collector.Quantile(a.DurBuckets, 0.90),
		"p99": collector.Quantile(a.DurBuckets, 0.99),
	}
	writeJSON(w, 200, map[string]interface{}{
		"ts":              latest.TS.UnixMilli(),
		"requestsByType":  a.ByType,
		"responsesByRcode": a.ByRcode,
		"requestsByProto": a.ByProto,
		"requestsByZone":  a.ByZone,
		"cache": map[string]float64{
			"hits": a.CacheHits, "misses": a.CacheMisses,
			"requests": a.CacheReqs, "entries": a.CacheEntries,
		},
		"forward": map[string]interface{}{
			"requests": a.ForwardReqs, "byRcode": a.ForwardRcode,
			"upstreams": a.Upstreams,
		},
		"histogram": hist,
		"pods":      latest.Pods,
		"panics":    a.Panics,
	})
}

func (s *Server) cluster(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, 200, s.clusterCached())
}

func (s *Server) corefile(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		content, rv, err := s.KC.GetCorefile()
		if err != nil {
			fail(w, 500, err.Error())
			return
		}
		writeJSON(w, 200, map[string]interface{}{
			"corefile": content, "resourceVersion": rv,
			"autoReload": strings.Contains(content, "reload"),
		})
	case http.MethodPut:
		var body struct {
			Corefile     string `json:"corefile"`
			CreateBackup bool   `json:"createBackup"`
			Note         string `json:"note"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			fail(w, 400, "invalid JSON")
			return
		}
		if err := corefile.Validate(body.Corefile); err != nil {
			fail(w, 400, err.Error())
			return
		}
		if body.CreateBackup {
			if old, _, err := s.KC.GetCorefile(); err == nil {
				_ = s.KC.SaveHistory(old, "ui", "auto-backup before edit")
			}
		}
		if err := s.KC.SetCorefile(body.Corefile); err != nil {
			fail(w, 500, err.Error())
			return
		}
		_ = s.KC.SaveHistory(body.Corefile, "ui", body.Note)
		writeJSON(w, 200, map[string]interface{}{
			"ok": true, "autoReload": strings.Contains(body.Corefile, "reload"),
		})
	default:
		fail(w, 405, "method not allowed")
	}
}

func (s *Server) history(w http.ResponseWriter, r *http.Request) {
	if id := r.URL.Query().Get("id"); id != "" {
		content, err := s.KC.HistoryContent(id)
		if err != nil {
			fail(w, 404, err.Error())
			return
		}
		writeJSON(w, 200, map[string]string{"id": id, "corefile": content})
		return
	}
	h, err := s.KC.History()
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, h)
}

func (s *Server) rollback(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		fail(w, 405, "method not allowed")
		return
	}
	var body struct {
		ID string `json:"id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.ID == "" {
		fail(w, 400, "id required")
		return
	}
	content, err := s.KC.HistoryContent(body.ID)
	if err != nil {
		fail(w, 404, err.Error())
		return
	}
	if old, _, err := s.KC.GetCorefile(); err == nil {
		_ = s.KC.SaveHistory(old, "ui", "auto-backup before rollback")
	}
	if err := s.KC.SetCorefile(content); err != nil {
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]interface{}{"ok": true, "restored": body.ID})
}

func (s *Server) validate(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Corefile string `json:"corefile"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		fail(w, 400, "invalid JSON")
		return
	}
	if err := corefile.Validate(body.Corefile); err != nil {
		writeJSON(w, 200, map[string]interface{}{"valid": false, "error": err.Error()})
		return
	}
	writeJSON(w, 200, map[string]interface{}{"valid": true})
}

func (s *Server) zones(w http.ResponseWriter, r *http.Request) {
	content, _, err := s.KC.GetCorefile()
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	blocks := corefile.Parse(content)
	writeJSON(w, 200, map[string]interface{}{
		"blocks":  blocks,
		"plugins": corefile.PluginNames(blocks),
	})
}

func (s *Server) pods(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, 200, s.cachedDNSPods())
}

func (s *Server) podLogs(w http.ResponseWriter, r *http.Request) {
	pod := r.URL.Query().Get("pod")
	if pod == "" {
		fail(w, 400, "pod required")
		return
	}
	tail := int64(200)
	if t := r.URL.Query().Get("tail"); t != "" {
		if v, err := strconv.ParseInt(t, 10, 64); err == nil && v > 0 && v <= 5000 {
			tail = v
		}
	}
	logs, err := s.KC.Logs(pod, tail)
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]string{"pod": pod, "logs": logs})
}

func (s *Server) scale(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		fail(w, 405, "method not allowed")
		return
	}
	var body struct {
		Replicas int32 `json:"replicas"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		fail(w, 400, "invalid JSON")
		return
	}
	if body.Replicas < 0 || body.Replicas > 20 {
		fail(w, 400, "replicas must be 0..20")
		return
	}
	if err := s.KC.Scale(body.Replicas); err != nil {
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]interface{}{"ok": true, "replicas": body.Replicas})
}

func (s *Server) restart(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		fail(w, 405, "method not allowed")
		return
	}
	if err := s.KC.Restart(); err != nil {
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]interface{}{"ok": true})
}

func (s *Server) query(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		fail(w, 405, "method not allowed")
		return
	}
	var body struct {
		Name   string `json:"name"`
		Type   string `json:"type"`
		Server string `json:"server"`
		Proto  string `json:"proto"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		fail(w, 400, "invalid JSON")
		return
	}
	if strings.TrimSpace(body.Name) == "" {
		fail(w, 400, "name required")
		return
	}
	if body.Server == "" {
		body.Server = "10.96.0.10:53" // kube-dns ClusterIP
	}
	if body.Type == "" {
		body.Type = "A"
	}
	writeJSON(w, 200, dnsq.Query(body.Name, body.Type, body.Server, body.Proto))
}

func (s *Server) queryTypes(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, 200, map[string]interface{}{
		"types":   dnsq.SupportedTypes(),
		"presets": dnsq.PresetTargets(),
	})
}

func (s *Server) events(w http.ResponseWriter, r *http.Request) {
	ev, err := s.KC.Events()
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, ev)
}
