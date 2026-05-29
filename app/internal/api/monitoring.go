package api

import (
	"fmt"
	"net/http"
	"time"

	"coredns-ui/internal/collector"
)

type target struct {
	Pod              string  `json:"pod"`
	IP               string  `json:"ip"`
	Endpoint         string  `json:"endpoint"`
	Up               bool    `json:"up"`
	LastScrapeAgeSec int64   `json:"lastScrapeAgeSec"`
	ScrapeMs         float64 `json:"scrapeMs"`
	Samples          int     `json:"samples"`
	Err              string  `json:"err"`
}

type catMetric struct {
	Name  string  `json:"name"`
	Type  string  `json:"type"`
	Help  string  `json:"help"`
	Value float64 `json:"value"`
	Unit  string  `json:"unit"`
	Group string  `json:"group"`
}

type healthCheck struct {
	ID     string `json:"id"`
	Label  string `json:"label"`
	Status string `json:"status"`
	Detail string `json:"detail"`
}

func (s *Server) monitoring(w http.ResponseWriter, r *http.Request) {
	snap, ok := s.Col.Latest()
	targets := buildTargets(snap, ok)
	writeJSON(w, 200, map[string]interface{}{
		"targets": targets,
		"catalog": buildCatalog(snap.Agg),
		"checks":  buildChecks(snap, targets, ok),
	})
}

func buildTargets(snap collector.Snapshot, ok bool) []target {
	out := []target{}
	if !ok {
		return out
	}
	age := int64(time.Since(snap.TS).Seconds())
	for _, p := range snap.Pods {
		out = append(out, target{
			Pod: p.Name, IP: p.IP, Endpoint: "http://" + p.IP + ":9153/metrics",
			Up: p.M.Up, LastScrapeAgeSec: age, ScrapeMs: p.ScrapeMs, Samples: p.Samples, Err: p.Err,
		})
	}
	return out
}

func buildCatalog(a collector.Metrics) []catMetric {
	rcodeTotal := 0.0
	for _, v := range a.ByRcode {
		rcodeTotal += v
	}
	return []catMetric{
		{"coredns_dns_requests_total", "counter", "Total DNS queries received, by zone/type/proto.", a.RequestsTotal, "queries", "Queries & responses"},
		{"coredns_dns_responses_total", "counter", "Total DNS responses sent, by response code.", rcodeTotal, "responses", "Queries & responses"},
		{"coredns_panics_total", "counter", "Number of panics recovered in the server.", a.Panics, "", "Queries & responses"},
		{"coredns_dns_request_duration_seconds_count", "histogram", "Number of observed request durations.", a.DurCount, "observations", "Latency"},
		{"coredns_dns_request_duration_seconds_sum", "histogram", "Sum of all request durations (seconds).", a.DurSum, "s", "Latency"},
		{"coredns_cache_hits_total", "counter", "Cache hits served without contacting upstream.", a.CacheHits, "hits", "Cache"},
		{"coredns_cache_misses_total", "counter", "Cache misses that required a lookup.", a.CacheMisses, "misses", "Cache"},
		{"coredns_cache_requests_total", "counter", "Total cache lookups.", a.CacheReqs, "lookups", "Cache"},
		{"coredns_cache_entries", "gauge", "Current number of entries in the cache.", a.CacheEntries, "entries", "Cache"},
		{"coredns_forward_requests_total", "counter", "Queries forwarded to upstream resolvers.", a.ForwardReqs, "queries", "Forwarding"},
		{"coredns_forward_request_duration_seconds_count", "histogram", "Number of observed forward durations.", a.ForwardLatCnt, "observations", "Forwarding"},
		{"process_resident_memory_bytes", "gauge", "Resident memory of the CoreDNS process.", a.MemBytes, "bytes", "Process / runtime"},
		{"go_goroutines", "gauge", "Number of goroutines currently running.", a.Goroutines, "", "Process / runtime"},
		{"process_cpu_seconds_total", "counter", "Total CPU time consumed (seconds).", a.CPUSeconds, "s", "Process / runtime"},
	}
}

func buildChecks(snap collector.Snapshot, targets []target, ok bool) []healthCheck {
	out := []healthCheck{}
	up := 0
	for _, t := range targets {
		if t.Up {
			up++
		}
	}
	// targets reachable
	st := "ok"
	det := fmt.Sprintf("%d of %d CoreDNS scrape targets responding", up, len(targets))
	if !ok || len(targets) == 0 {
		st, det = "warn", "Collector has not scraped any targets yet"
	} else if up == 0 {
		st, det = "err", "No CoreDNS targets are responding on :9153"
	} else if up < len(targets) {
		st = "warn"
	}
	out = append(out, healthCheck{"targets", "Scrape targets reachable", st, det})

	a := snap.Agg
	// panics
	if a.Panics > 0 {
		out = append(out, healthCheck{"panics", "No CoreDNS panics", "err", fmt.Sprintf("%.0f panics recorded", a.Panics)})
	} else {
		out = append(out, healthCheck{"panics", "No CoreDNS panics", "ok", "No panics observed"})
	}
	// forward health
	badUp := []string{}
	for to, u := range a.Upstreams {
		if u.Failures > 0 {
			badUp = append(badUp, to)
		}
	}
	if len(a.Upstreams) == 0 {
		out = append(out, healthCheck{"forward", "Upstream resolvers healthy", "ok", "No upstream traffic yet"})
	} else if len(badUp) > 0 {
		out = append(out, healthCheck{"forward", "Upstream resolvers healthy", "warn", fmt.Sprintf("Health-check failures on %d upstream(s)", len(badUp))})
	} else {
		out = append(out, healthCheck{"forward", "Upstream resolvers healthy", "ok", fmt.Sprintf("%d upstream(s), no health-check failures", len(a.Upstreams))})
	}
	// cache ratio
	if a.CacheHits+a.CacheMisses > 0 {
		ratio := a.CacheHits / (a.CacheHits + a.CacheMisses)
		cs := "ok"
		if ratio < 0.3 {
			cs = "warn"
		}
		out = append(out, healthCheck{"cache", "Cache effectiveness", cs, fmt.Sprintf("%.1f%% lifetime hit ratio", ratio*100)})
	} else {
		out = append(out, healthCheck{"cache", "Cache effectiveness", "ok", "No cache activity yet"})
	}
	// latency
	p99 := collector.Quantile(a.DurBuckets, 0.99) * 1000
	ls := "ok"
	if p99 > 100 {
		ls = "warn"
	}
	out = append(out, healthCheck{"latency", "Tail latency (p99)", ls, fmt.Sprintf("p99 = %.2f ms", p99)})
	return out
}
