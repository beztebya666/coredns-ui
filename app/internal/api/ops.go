package api

import (
	"net/http"
	"time"

	"coredns-ui/internal/corefile"
	"coredns-ui/internal/k8s"
)

// nodeLocal reports the NodeLocal DNSCache DaemonSet (if installed) + coverage.
func (s *Server) nodeLocal(w http.ResponseWriter, r *http.Request) {
	info, err := s.KC.NodeLocalDNS()
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, info)
}

// podDetail returns a single CoreDNS pod's metadata, latest per-pod scrape
// metrics and a recent log tail — the data behind the Pods drilldown drawer.
func (s *Server) podDetail(w http.ResponseWriter, r *http.Request) {
	pod := r.URL.Query().Get("pod")
	if pod == "" {
		fail(w, 400, "pod required")
		return
	}
	var info *k8s.PodInfo
	pods := s.cachedDNSPods()
	for i := range pods {
		if pods[i].Name == pod {
			info = &pods[i]
			break
		}
	}
	if info == nil {
		fail(w, 404, "pod not found")
		return
	}
	out := map[string]interface{}{"pod": info}
	if snap, ok := s.Col.Latest(); ok {
		for i := range snap.Pods {
			if snap.Pods[i].Name == pod {
				m := snap.Pods[i]
				out["metrics"] = m
				out["scrapeTS"] = snap.TS.UnixMilli()
				break
			}
		}
	}
	if logs, err := s.KC.Logs(pod, 150); err == nil {
		out["logs"] = logs
	}
	writeJSON(w, 200, out)
}

// recommendedPlugins are CoreDNS best-practice plugins the doctor checks for.
var recommendedPlugins = []struct{ name, severity, why string }{
	{"errors", "warn", "Surfaces plugin errors on stdout — without it failures are silent."},
	{"health", "info", "Exposes /health for the liveness probe."},
	{"ready", "info", "Exposes /ready so traffic only hits initialised pods."},
	{"prometheus", "warn", "Exposes :9153 metrics — required for this UI's Prometheus data source & scrape."},
	{"cache", "warn", "Caches answers — the single biggest latency & upstream-load win."},
	{"loop", "info", "Detects forwarding loops at startup (prevents crash-loops)."},
	{"reload", "info", "Hot-reloads the Corefile without restarting CoreDNS."},
	{"loadbalance", "info", "Shuffles A/AAAA records across backends."},
	{"log", "info", "Per-query logging — also powers this UI's log-plugin tracer."},
}

// corefileDoctor analyses the live Corefile and recommends best-practice plugins
// that aren't present, with a simple coverage score.
func (s *Server) corefileDoctor(w http.ResponseWriter, r *http.Request) {
	cf, _, err := s.KC.GetCorefile()
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	blocks := corefile.Parse(cf)
	plugins := corefile.PluginNames(blocks)
	have := map[string]bool{}
	for _, p := range plugins {
		have[p] = true
	}
	type rec struct {
		Plugin   string `json:"plugin"`
		Severity string `json:"severity"`
		Why      string `json:"why"`
		Present  bool   `json:"present"`
	}
	recs := make([]rec, 0, len(recommendedPlugins))
	score, max := 0, 0
	for _, rp := range recommendedPlugins {
		present := have[rp.name]
		max++
		if present {
			score++
		}
		recs = append(recs, rec{rp.name, rp.severity, rp.why, present})
	}
	writeJSON(w, 200, map[string]interface{}{
		"plugins":         plugins,
		"recommendations": recs,
		"score":           score,
		"max":             max,
		"serverBlocks":    len(blocks),
	})
}

// exportBundle returns a portable snapshot of the whole coredns-ui config
// (Corefile + UI settings + a history count) as a downloadable JSON file.
func (s *Server) exportBundle(w http.ResponseWriter, r *http.Request) {
	cf, rv, err := s.KC.GetCorefile()
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	ui := s.KC.GetUIConfig()
	histCount := 0
	if h, err := s.KC.History(); err == nil {
		histCount = len(h)
	}
	bundle := map[string]interface{}{
		"tool":                    "coredns-ui",
		"generatedAt":             time.Now().Format(time.RFC3339),
		"corefile":                cf,
		"corefileResourceVersion": rv,
		"uiConfig":                ui,
		"historyRevisions":        histCount,
	}
	w.Header().Set("Content-Disposition", `attachment; filename="coredns-ui-config-bundle.json"`)
	writeJSON(w, 200, bundle)
}
