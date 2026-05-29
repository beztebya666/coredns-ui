package api

import (
	"encoding/json"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"coredns-ui/internal/dnstap"
	"coredns-ui/internal/k8s"
)

func dnstapTarget() string {
	if v := strings.TrimSpace(os.Getenv("DNSTAP_TARGET")); v != "" {
		return v
	}
	return "/var/lib/coredns-dnstap/dnstap.sock"
}

// ipRef resolves a pod IP to its endpoint (pod/service/namespace), cached 60s.
func (s *Server) ipRef(ip string) (k8s.EndpointRef, bool) {
	s.ipMu.Lock()
	defer s.ipMu.Unlock()
	if s.ipIdx == nil || time.Since(s.ipAt) > 60*time.Second {
		if m, err := s.KC.IPIndex(); err == nil {
			s.ipIdx = m
			s.ipAt = time.Now()
		}
	}
	r, ok := s.ipIdx[ip]
	return r, ok
}

func ipLabel(r k8s.EndpointRef) string {
	if r.Pod != "" {
		return r.Pod
	}
	if r.Service != "" {
		return r.Service
	}
	return ""
}

func (s *Server) dnsStatus(w http.ResponseWriter, r *http.Request) {
	st := s.Agg.Status()
	cf, _, _ := s.KC.GetCorefile()
	st["enabledInCorefile"] = strings.Contains(cf, "dnstap ")
	st["target"] = dnstapTarget()
	writeJSON(w, 200, st)
}

func (s *Server) dnsLive(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	limit := 200
	if v := q.Get("limit"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			limit = n
		}
	}
	evs := s.Agg.Live(limit, q.Get("ns"), q.Get("rcode"), q.Get("source"), q.Get("q"))
	for i := range evs {
		if ref, ok := s.ipRef(evs[i].Client); ok {
			evs[i].ClientName = ipLabel(ref)
			evs[i].ClientNs = ref.Namespace
		}
	}
	writeJSON(w, 200, evs)
}

func (s *Server) dnsStats(w http.ResponseWriter, r *http.Request) {
	st := s.Agg.Stats()
	if rows, ok := st["byClient"].([]dnstap.Row); ok {
		en := make([]map[string]interface{}, 0, len(rows))
		for _, rr := range rows {
			m := map[string]interface{}{"key": rr.Key, "count": rr.Count, "avgMs": rr.AvgMs, "errors": rr.Errors, "nx": rr.NX}
			if ref, ok := s.ipRef(rr.Key); ok {
				m["name"] = ipLabel(ref)
				m["namespace"] = ref.Namespace
			}
			en = append(en, m)
		}
		st["byClient"] = en
	}
	writeJSON(w, 200, st)
}

func (s *Server) dnsTrace(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	limit := 40
	if v := q.Get("limit"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			limit = n
		}
	}
	groups := s.Agg.Trace(q.Get("client"), q.Get("name"), limit)
	for _, g := range groups {
		if c, ok := g["client"].(string); ok {
			if ref, ok := s.ipRef(c); ok {
				g["clientName"] = ipLabel(ref)
				g["clientNs"] = ref.Namespace
			}
		}
	}
	writeJSON(w, 200, groups)
}

// dnsAnalytics returns search-path efficiency, AAAA overhead and problem-name
// breakdowns derived from the dnstap ring; client samples are resolved to pods.
func (s *Server) dnsAnalytics(w http.ResponseWriter, r *http.Request) {
	out := s.Agg.Analytics()
	resolveSamples := func(key string) {
		rows, ok := out[key].([]dnstap.NameProblem)
		if !ok {
			return
		}
		en := make([]map[string]interface{}, 0, len(rows))
		for _, p := range rows {
			m := map[string]interface{}{"name": p.Name, "count": p.Count, "total": p.Total, "sample": p.Sample}
			if p.Sample != "" {
				if ref, ok := s.ipRef(p.Sample); ok {
					m["sampleLabel"] = ipLabel(ref)
					m["sampleNs"] = ref.Namespace
				}
			}
			en = append(en, m)
		}
		out[key] = en
	}
	resolveSamples("nxdomainNames")
	resolveSamples("servfailNames")
	writeJSON(w, 200, out)
}

func hasDirective(cf, name string) bool {
	for _, l := range strings.Split(cf, "\n") {
		f := strings.Fields(strings.TrimSpace(l))
		if len(f) > 0 && f[0] == name {
			return true
		}
	}
	return false
}

func removeDirectiveLines(cf, name string) string {
	out := []string{}
	for _, l := range strings.Split(cf, "\n") {
		f := strings.Fields(strings.TrimSpace(l))
		if len(f) > 0 && f[0] == name {
			continue
		}
		out = append(out, l)
	}
	return strings.Join(out, "\n")
}

func insertAfterFirstBrace(cf, directive string) string {
	lines := strings.Split(cf, "\n")
	out := make([]string, 0, len(lines)+1)
	inserted := false
	for _, l := range lines {
		out = append(out, l)
		if !inserted && strings.HasSuffix(strings.TrimSpace(l), "{") {
			out = append(out, directive)
			inserted = true
		}
	}
	return strings.Join(out, "\n")
}

// dnsSource gets/sets the tracing source: off | dnstap | log (mutually exclusive).
func (s *Server) dnsSource(w http.ResponseWriter, r *http.Request) {
	cf, _, _ := s.KC.GetCorefile()
	switch r.Method {
	case http.MethodGet:
		mode := "off"
		if hasDirective(cf, "dnstap") {
			mode = "dnstap"
		} else if hasDirective(cf, "log") {
			mode = "log"
		}
		writeJSON(w, 200, map[string]interface{}{"mode": mode, "logRunning": s.Log.Running(), "dnstapTarget": dnstapTarget()})
	case http.MethodPost:
		var body struct {
			Mode string `json:"mode"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			fail(w, 400, "invalid JSON")
			return
		}
		if body.Mode != "off" && body.Mode != "dnstap" && body.Mode != "log" {
			fail(w, 400, "mode must be off|dnstap|log")
			return
		}
		_ = s.KC.SaveHistory(cf, "ui", "backup before changing tracing source")
		cf = removeDirectiveLines(cf, "dnstap")
		cf = removeDirectiveLines(cf, "log")
		switch body.Mode {
		case "dnstap":
			cf = insertAfterFirstBrace(cf, "    dnstap "+dnstapTarget()+" full")
			s.Log.Stop()
		case "log":
			cf = insertAfterFirstBrace(cf, "    log")
			s.Log.Start()
		case "off":
			s.Log.Stop()
		}
		if err := s.KC.SetCorefile(cf); err != nil {
			fail(w, 500, err.Error())
			return
		}
		_ = s.KC.Restart()
		s.Agg.Clear()
		writeJSON(w, 200, map[string]interface{}{"ok": true, "mode": body.Mode})
	default:
		fail(w, 405, "method not allowed")
	}
}

// dnsClear drops all buffered events and resets aggregate counters.
func (s *Server) dnsClear(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		fail(w, 405, "method not allowed")
		return
	}
	s.Agg.Clear()
	writeJSON(w, 200, map[string]interface{}{"ok": true})
}

// dnsBuffer sets the in-memory retention (ring capacity).
func (s *Server) dnsBuffer(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		fail(w, 405, "method not allowed")
		return
	}
	var body struct {
		Capacity int `json:"capacity"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		fail(w, 400, "invalid JSON")
		return
	}
	s.Agg.SetCapacity(body.Capacity)
	writeJSON(w, 200, map[string]interface{}{"ok": true, "capacity": body.Capacity})
}

// dnsEnable injects the dnstap directive into the Corefile (with a backup) and
// restarts CoreDNS so it applies immediately.
func (s *Server) dnsEnable(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		fail(w, 405, "method not allowed")
		return
	}
	cf, _, err := s.KC.GetCorefile()
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	if strings.Contains(cf, "dnstap ") {
		writeJSON(w, 200, map[string]interface{}{"ok": true, "alreadyEnabled": true})
		return
	}
	_ = s.KC.SaveHistory(cf, "ui", "backup before enabling dnstap")
	directive := "    dnstap " + dnstapTarget() + " full"
	lines := strings.Split(cf, "\n")
	out := make([]string, 0, len(lines)+1)
	inserted := false
	for _, ln := range lines {
		out = append(out, ln)
		if !inserted && strings.HasSuffix(strings.TrimSpace(ln), "{") {
			out = append(out, directive)
			inserted = true
		}
	}
	if !inserted {
		fail(w, 400, "could not find a server block to inject dnstap")
		return
	}
	if err := s.KC.SetCorefile(strings.Join(out, "\n")); err != nil {
		fail(w, 500, err.Error())
		return
	}
	_ = s.KC.SaveHistory(strings.Join(out, "\n"), "ui", "enabled dnstap")
	_ = s.KC.Restart() // fresh pod mounts the updated ConfigMap immediately
	writeJSON(w, 200, map[string]interface{}{"ok": true, "target": dnstapTarget(), "restarted": true})
}

// dnsDisable removes dnstap directives from the Corefile and restarts CoreDNS.
func (s *Server) dnsDisable(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		fail(w, 405, "method not allowed")
		return
	}
	cf, _, err := s.KC.GetCorefile()
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	if !strings.Contains(cf, "dnstap ") {
		writeJSON(w, 200, map[string]interface{}{"ok": true, "alreadyDisabled": true})
		return
	}
	_ = s.KC.SaveHistory(cf, "ui", "backup before disabling dnstap")
	lines := strings.Split(cf, "\n")
	out := make([]string, 0, len(lines))
	for _, ln := range lines {
		if strings.HasPrefix(strings.TrimSpace(ln), "dnstap ") {
			continue
		}
		out = append(out, ln)
	}
	if err := s.KC.SetCorefile(strings.Join(out, "\n")); err != nil {
		fail(w, 500, err.Error())
		return
	}
	_ = s.KC.Restart()
	writeJSON(w, 200, map[string]interface{}{"ok": true, "restarted": true})
}
