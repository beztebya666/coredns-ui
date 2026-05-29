package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"

	"coredns-ui/internal/collector"
)

type thresholds struct {
	P99Ms            float64 `json:"p99Ms"`
	ServfailQps      float64 `json:"servfailQps"`
	NxdomainRatio    float64 `json:"nxdomainRatio"`
	CacheHitRatioMin float64 `json:"cacheHitRatioMin"`
}

func defaultThresholds() thresholds {
	return thresholds{P99Ms: 100, ServfailQps: 1, NxdomainRatio: 0.6, CacheHitRatioMin: 0.2}
}

func (s *Server) loadThresholds() thresholds {
	t := defaultThresholds()
	if v := s.KC.GetUIConfig()["alertThresholds"]; strings.TrimSpace(v) != "" {
		_ = json.Unmarshal([]byte(v), &t)
	}
	return t
}

type alert struct {
	ID        string `json:"id"`
	Label     string `json:"label"`
	Status    string `json:"status"` // ok | warn | critical
	Value     string `json:"value"`
	Threshold string `json:"threshold"`
	Detail    string `json:"detail"`
}

func (s *Server) alerts(w http.ResponseWriter, r *http.Request) {
	th := s.loadThresholds()
	latest, ok := s.Col.Latest()
	a := latest.Agg
	desired, ready, _ := s.cachedDeployment()
	out := []alert{}

	if !ok || ready == 0 {
		out = append(out, alert{"coredns_up", "CoreDNS availability", "critical", fmt.Sprintf("%d/%d ready", ready, desired), "≥1 ready", "No CoreDNS replicas are ready to serve DNS"})
	} else {
		out = append(out, alert{"coredns_up", "CoreDNS availability", "ok", fmt.Sprintf("%d/%d ready", ready, desired), "≥1 ready", "CoreDNS is serving"})
	}

	p99 := collector.Quantile(a.DurBuckets, 0.99) * 1000
	st := "ok"
	if p99 > th.P99Ms*2 {
		st = "critical"
	} else if p99 > th.P99Ms {
		st = "warn"
	}
	out = append(out, alert{"latency_p99", "Tail latency (p99)", st, fmt.Sprintf("%.2f ms", p99), fmt.Sprintf("< %.0f ms", th.P99Ms), "Lifetime p99 request duration"})

	if s0, s1, okp := s.pair(); okp {
		dt := s1.TS.Sub(s0.TS).Seconds()
		sf := rate(s0.Agg.ByRcode["SERVFAIL"], s1.Agg.ByRcode["SERVFAIL"], dt)
		ss := "ok"
		if sf > th.ServfailQps*5 {
			ss = "critical"
		} else if sf > th.ServfailQps {
			ss = "warn"
		}
		out = append(out, alert{"servfail", "SERVFAIL rate", ss, fmt.Sprintf("%.2f /s", sf), fmt.Sprintf("< %.0f /s", th.ServfailQps), "Server-failure responses per second"})
	}

	var total float64
	for _, v := range a.ByRcode {
		total += v
	}
	if total > 0 {
		ratio := a.ByRcode["NXDOMAIN"] / total
		ns := "ok"
		if ratio > th.NxdomainRatio {
			ns = "warn"
		}
		out = append(out, alert{"nxdomain", "NXDOMAIN ratio", ns, fmt.Sprintf("%.1f%%", ratio*100), fmt.Sprintf("< %.0f%%", th.NxdomainRatio*100), "Share of NXDOMAIN (search-path lookups inflate this)"})
	}

	if a.CacheHits+a.CacheMisses > 0 {
		hr := a.CacheHits / (a.CacheHits + a.CacheMisses)
		cs := "ok"
		if hr < th.CacheHitRatioMin {
			cs = "warn"
		}
		out = append(out, alert{"cache", "Cache hit ratio", cs, fmt.Sprintf("%.1f%%", hr*100), fmt.Sprintf("> %.0f%%", th.CacheHitRatioMin*100), "Lifetime cache effectiveness"})
	}

	badUp := 0
	for _, u := range a.Upstreams {
		if u.Failures > 0 {
			badUp++
		}
	}
	us := "ok"
	if badUp > 0 {
		us = "warn"
	}
	out = append(out, alert{"forward", "Upstream health", us, fmt.Sprintf("%d failing", badUp), "0 failing", "Forward health-check failures across upstreams"})

	ps := "ok"
	if a.Panics > 0 {
		ps = "critical"
	}
	out = append(out, alert{"panics", "CoreDNS panics", ps, fmt.Sprintf("%.0f", a.Panics), "0", "Recovered panics inside CoreDNS"})

	cf, _, _ := s.KC.GetCorefile()
	if strings.Contains(cf, "dnstap ") {
		recv, _ := s.Agg.Status()["receiving"].(bool)
		dts := "ok"
		val := "receiving"
		if !recv {
			dts, val = "warn", "no events"
		}
		out = append(out, alert{"dnstap", "DNS tracing stream", dts, val, "receiving", "dnstap collector is enabled and receiving events"})
	}

	firing := 0
	for _, al := range out {
		if al.Status != "ok" {
			firing++
		}
	}
	writeJSON(w, 200, map[string]interface{}{"alerts": out, "firing": firing, "thresholds": th})
}

func (s *Server) alertsConfig(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		fail(w, 405, "method not allowed")
		return
	}
	var t thresholds
	if err := json.NewDecoder(r.Body).Decode(&t); err != nil {
		fail(w, 400, "invalid JSON")
		return
	}
	b, _ := json.Marshal(t)
	if err := s.KC.SetUIConfig("alertThresholds", string(b)); err != nil {
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]interface{}{"ok": true, "thresholds": t})
}
