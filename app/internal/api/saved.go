package api

import (
	"encoding/json"
	"net/http"
)

type savedQuery struct {
	Name string `json:"name"`
	Expr string `json:"expr"`
}

// savedQueries lists or stores named PromQL queries (persisted in the config CM).
func (s *Server) savedQueries(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		var qs []savedQuery
		if raw := s.KC.GetUIConfig()["savedQueries"]; raw != "" {
			_ = json.Unmarshal([]byte(raw), &qs)
		}
		if qs == nil {
			qs = []savedQuery{}
		}
		writeJSON(w, 200, qs)
	case http.MethodPost:
		var body struct {
			Queries []savedQuery `json:"queries"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			fail(w, 400, "invalid JSON")
			return
		}
		b, _ := json.Marshal(body.Queries)
		if err := s.KC.SetUIConfig("savedQueries", string(b)); err != nil {
			fail(w, 500, err.Error())
			return
		}
		writeJSON(w, 200, map[string]interface{}{"ok": true, "count": len(body.Queries)})
	default:
		fail(w, 405, "method not allowed")
	}
}
