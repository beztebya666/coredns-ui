package api

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"strings"
	"time"

	"coredns-ui/internal/promql"
)

// LoadConfig resolves the Prometheus URL from env (PROMETHEUS_URL), overridden
// by the persisted UI config ConfigMap if present.
func (s *Server) LoadConfig() {
	s.PromURL = strings.TrimSpace(os.Getenv("PROMETHEUS_URL"))
	if v := s.KC.GetUIConfig()["prometheusURL"]; strings.TrimSpace(v) != "" {
		s.PromURL = strings.TrimSpace(v)
	}
	// resume log-plugin tracing if it's already enabled in the Corefile
	if s.Log != nil {
		if cf, _, err := s.KC.GetCorefile(); err == nil && hasDirective(cf, "log") {
			s.Log.Start()
		}
	}
}

func (s *Server) promClient() *promql.Client {
	s.promMu.Lock()
	defer s.promMu.Unlock()
	want := strings.TrimRight(strings.TrimSpace(s.PromURL), "/")
	if s.prom == nil || s.prom.URL() != want {
		s.prom = promql.New(s.PromURL)
	}
	return s.prom
}

func (s *Server) datasources(w http.ResponseWriter, r *http.Request) {
	snap, ok := s.Col.Latest()
	up := 0
	for _, p := range snap.Pods {
		if p.M.Up {
			up++
		}
	}
	out := map[string]interface{}{
		"directScrape": map[string]interface{}{
			"enabled":            true,
			"intervalSec":        s.Col.Interval(),
			"targets":            len(snap.Pods),
			"up":                 up,
			"collectorUptimeSec": int64(time.Since(s.Col.StartedAt()).Seconds()),
			"healthy":            ok && up > 0,
		},
	}
	pc := s.promClient()
	prom := map[string]interface{}{"configured": pc.Enabled(), "url": pc.URL(), "pollIntervalSec": s.Col.Interval()}
	if pc.Enabled() {
		cx, cancel := context.WithTimeout(r.Context(), 6*time.Second)
		defer cancel()
		reachable, ver, err := pc.Ping(cx)
		prom["reachable"] = reachable
		prom["version"] = ver
		if err != nil {
			prom["error"] = err.Error()
		}
	}
	out["prometheus"] = prom
	writeJSON(w, 200, out)
}

func (s *Server) setPrometheus(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		fail(w, 405, "method not allowed")
		return
	}
	var body struct {
		URL string `json:"url"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		fail(w, 400, "invalid JSON")
		return
	}
	url := strings.TrimSpace(body.URL)
	if err := s.KC.SetUIConfig("prometheusURL", url); err != nil {
		fail(w, 500, err.Error())
		return
	}
	s.promMu.Lock()
	s.PromURL = url
	s.prom = promql.New(url)
	pc := s.prom
	s.promMu.Unlock()

	resp := map[string]interface{}{"ok": true, "url": url, "configured": pc.Enabled()}
	if pc.Enabled() {
		cx, cancel := context.WithTimeout(r.Context(), 6*time.Second)
		defer cancel()
		reachable, ver, err := pc.Ping(cx)
		resp["reachable"] = reachable
		resp["version"] = ver
		if err != nil {
			resp["error"] = err.Error()
		}
	}
	writeJSON(w, 200, resp)
}

// reconcile queries Prometheus for each metric coredns-ui tracks and compares
// presence + value against the built-in direct scrape.
func (s *Server) reconcile(w http.ResponseWriter, r *http.Request) {
	pc := s.promClient()
	if !pc.Enabled() {
		fail(w, 400, "Prometheus is not configured")
		return
	}
	snap, _ := s.Col.Latest()
	cat := buildCatalog(snap.Agg)
	cx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
	defer cancel()

	type row struct {
		Name        string  `json:"name"`
		Type        string  `json:"type"`
		Group       string  `json:"group"`
		ScrapeValue float64 `json:"scrapeValue"`
		Present      bool   `json:"present"`
		PromValue   float64 `json:"promValue"`
	}
	rows := make([]row, 0, len(cat))
	present := 0
	for _, m := range cat {
		val, ok := pc.ScalarSum(cx, "sum("+m.Name+")")
		if ok {
			present++
		}
		rows = append(rows, row{m.Name, m.Type, m.Group, m.Value, ok, val})
	}
	writeJSON(w, 200, map[string]interface{}{
		"url": pc.URL(), "total": len(rows), "present": present, "metrics": rows,
	})
}

func (s *Server) promQuery(w http.ResponseWriter, r *http.Request) {
	pc := s.promClient()
	if !pc.Enabled() {
		fail(w, 400, "Prometheus is not configured")
		return
	}
	q := r.URL.Query().Get("q")
	if strings.TrimSpace(q) == "" {
		fail(w, 400, "query (q) required")
		return
	}
	cx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()
	res, err := pc.Instant(cx, q)
	if err != nil {
		fail(w, 502, err.Error())
		return
	}
	writeJSON(w, 200, map[string]interface{}{"query": q, "result": res})
}
