package api

import (
	"sync"
	"time"

	"coredns-ui/internal/k8s"
)

// apiCache memoizes the API-server reads that the hot-polled /api/overview and
// /api/pods endpoints depend on, so the UI refresh rate never translates into
// API-server QPS faster than the collector's scrape interval. This is what makes
// the dashboard safe to run against a 100k-service production cluster.
type apiCache struct {
	mu sync.Mutex

	depAt                          time.Time
	depDesired, depReady, depAvail int32

	podsAt time.Time
	pods   []k8s.PodInfo
}

func (s *Server) cacheTTL() time.Duration {
	d := time.Duration(s.Col.Interval()) * time.Second
	if d < 5*time.Second {
		d = 5 * time.Second
	}
	return d
}

func (s *Server) cachedDeployment() (int32, int32, int32) {
	s.cache.mu.Lock()
	defer s.cache.mu.Unlock()
	if !s.cache.depAt.IsZero() && time.Since(s.cache.depAt) < s.cacheTTL() {
		return s.cache.depDesired, s.cache.depReady, s.cache.depAvail
	}
	if d, r, a, err := s.KC.DeploymentState(); err == nil {
		s.cache.depDesired, s.cache.depReady, s.cache.depAvail = d, r, a
		s.cache.depAt = time.Now()
	}
	return s.cache.depDesired, s.cache.depReady, s.cache.depAvail
}

func (s *Server) cachedDNSPods() []k8s.PodInfo {
	s.cache.mu.Lock()
	defer s.cache.mu.Unlock()
	if s.cache.pods != nil && time.Since(s.cache.podsAt) < s.cacheTTL() {
		return s.cache.pods
	}
	if p, err := s.KC.DNSPods(); err == nil {
		s.cache.pods = p
		s.cache.podsAt = time.Now()
	}
	if s.cache.pods == nil {
		return []k8s.PodInfo{}
	}
	return s.cache.pods
}
