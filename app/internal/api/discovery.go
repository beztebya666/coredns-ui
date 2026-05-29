package api

import (
	"net/http"
	"strconv"

	"coredns-ui/internal/k8s"
)

func (s *Server) namespaces(w http.ResponseWriter, r *http.Request) {
	ns, err := s.KC.Namespaces()
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	if ns == nil {
		ns = []string{}
	}
	writeJSON(w, 200, ns)
}

func (s *Server) namespaceStats(w http.ResponseWriter, r *http.Request) {
	st, scanned, truncated, err := s.KC.NamespaceStats(5000)
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	if st == nil {
		st = []k8s.NsStat{}
	}
	writeJSON(w, 200, map[string]interface{}{"namespaces": st, "scanned": scanned, "truncated": truncated})
}

func (s *Server) services(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	limit := 200
	if v := q.Get("limit"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			limit = n
		}
	}
	items, total, scanned, truncated, err := s.KC.SearchServices(q.Get("q"), q.Get("ns"), limit)
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	if items == nil {
		items = []k8s.ServiceInfo{}
	}
	writeJSON(w, 200, map[string]interface{}{
		"items": items, "total": total, "scanned": scanned, "truncated": truncated,
	})
}
