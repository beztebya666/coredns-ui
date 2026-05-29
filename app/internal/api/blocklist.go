package api

import (
	"encoding/json"
	"net/http"
	"regexp"
	"sort"
	"strings"
)

// Blocklist (RPZ-style sinkhole) is implemented as a single managed `template`
// block injected into the Corefile that answers NXDOMAIN for matching names.
// CoreDNS 1.8.6 ships the template plugin, so no upgrade is needed.
const (
	blkBegin = "# coredns-ui-blocklist:begin"
	blkEnd   = "# coredns-ui-blocklist:end"
)

var domainRe = regexp.MustCompile(`^[a-z0-9.-]+$`)

func sanitizeDomains(in []string) []string {
	seen := map[string]bool{}
	out := []string{}
	for _, d := range in {
		d = strings.ToLower(strings.TrimSpace(strings.TrimSuffix(strings.TrimSpace(d), ".")))
		if d == "" || !domainRe.MatchString(d) || seen[d] {
			continue
		}
		seen[d] = true
		out = append(out, d)
	}
	sort.Strings(out)
	return out
}

func removeManagedBlock(cf string) string {
	out := []string{}
	skip := false
	for _, l := range strings.Split(cf, "\n") {
		t := strings.TrimSpace(l)
		if t == blkBegin {
			skip = true
			continue
		}
		if t == blkEnd {
			skip = false
			continue
		}
		if !skip {
			out = append(out, l)
		}
	}
	return strings.Join(out, "\n")
}

func blockDirective(domains []string) string {
	esc := make([]string, 0, len(domains))
	for _, d := range domains {
		esc = append(esc, strings.ReplaceAll(d, ".", `\.`))
	}
	regex := `(^|[.])(` + strings.Join(esc, "|") + `)[.]$`
	return "    " + blkBegin + "\n" +
		"    template ANY ANY {\n" +
		"      match " + regex + "\n" +
		"      rcode NXDOMAIN\n" +
		"    }\n" +
		"    " + blkEnd
}

func (s *Server) blocklist(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		cf, _, _ := s.KC.GetCorefile()
		domains := []string{}
		for _, l := range strings.Split(s.KC.GetUIConfig()["blocklist"], "\n") {
			if t := strings.TrimSpace(l); t != "" {
				domains = append(domains, t)
			}
		}
		writeJSON(w, 200, map[string]interface{}{
			"domains": domains, "count": len(domains),
			"enabled": strings.Contains(cf, blkBegin),
		})
	case http.MethodPost:
		var body struct {
			Domains []string `json:"domains"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			fail(w, 400, "invalid JSON")
			return
		}
		domains := sanitizeDomains(body.Domains)
		_ = s.KC.SetUIConfig("blocklist", strings.Join(domains, "\n"))

		cf, _, err := s.KC.GetCorefile()
		if err != nil {
			fail(w, 500, err.Error())
			return
		}
		_ = s.KC.SaveHistory(cf, "ui", "backup before blocklist change")
		cf = removeManagedBlock(cf)
		if len(domains) > 0 {
			lines := strings.Split(cf, "\n")
			out := make([]string, 0, len(lines)+6)
			inserted := false
			for _, l := range lines {
				out = append(out, l)
				if !inserted && strings.HasSuffix(strings.TrimSpace(l), "{") {
					out = append(out, blockDirective(domains))
					inserted = true
				}
			}
			cf = strings.Join(out, "\n")
		}
		if err := s.KC.SetCorefile(cf); err != nil {
			fail(w, 500, err.Error())
			return
		}
		_ = s.KC.Restart()
		writeJSON(w, 200, map[string]interface{}{"ok": true, "count": len(domains), "enabled": len(domains) > 0})
	default:
		fail(w, 405, "method not allowed")
	}
}
