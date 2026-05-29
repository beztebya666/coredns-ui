// Package logtap is an alternative DNS tracer that streams the CoreDNS pods'
// stdout (the `log` plugin) and parses each query line. It needs no hostPath and
// no Deployment patch — only `log` in the Corefile — so it works on any
// CoreDNS 1.8.6 cluster (including multi-node). It can't distinguish cache vs
// forward or report answer counts; for that use dnstap.
package logtap

import (
	"bufio"
	"context"
	"regexp"
	"strconv"
	"sync"
	"time"

	"coredns-ui/internal/dnstap"
	"coredns-ui/internal/k8s"
)

// CoreDNS `log` plugin default (combined) format, e.g.:
// [INFO] 10.244.0.5:1234 - 12345 "A IN example.com. udp 29 false 512" NOERROR qr,aa,rd 100 0.000123s
var logRe = regexp.MustCompile(`(\d{1,3}(?:\.\d{1,3}){3}):\d+ - \d+ "([A-Z0-9]+) [A-Z]+ (\S+) (udp|tcp) \d+ \S+ \d+" ([A-Z]+) \S+ \d+ ([0-9.]+)s`)

type Streamer struct {
	kc  *k8s.Client
	agg *dnstap.Aggregator

	mu      sync.Mutex
	running bool
	cancel  context.CancelFunc
	streams map[string]bool
}

func New(kc *k8s.Client, agg *dnstap.Aggregator) *Streamer {
	return &Streamer{kc: kc, agg: agg, streams: map[string]bool{}}
}

func (s *Streamer) Running() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.running
}

func (s *Streamer) Start() {
	s.mu.Lock()
	if s.running {
		s.mu.Unlock()
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	s.cancel = cancel
	s.running = true
	s.mu.Unlock()
	go s.loop(ctx)
}

func (s *Streamer) Stop() {
	s.mu.Lock()
	if s.cancel != nil {
		s.cancel()
		s.cancel = nil
	}
	s.running = false
	s.streams = map[string]bool{}
	s.mu.Unlock()
}

func (s *Streamer) loop(ctx context.Context) {
	t := time.NewTicker(15 * time.Second)
	defer t.Stop()
	s.discover(ctx)
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			s.discover(ctx)
		}
	}
}

func (s *Streamer) discover(ctx context.Context) {
	pods, err := s.kc.DNSPods()
	if err != nil {
		return
	}
	for _, p := range pods {
		if p.Name == "" {
			continue
		}
		s.mu.Lock()
		if s.streams[p.Name] {
			s.mu.Unlock()
			continue
		}
		s.streams[p.Name] = true
		s.mu.Unlock()
		go s.stream(ctx, p.Name)
	}
}

func (s *Streamer) stream(ctx context.Context, pod string) {
	defer func() {
		s.mu.Lock()
		delete(s.streams, pod)
		s.mu.Unlock()
	}()
	rc, err := s.kc.StreamPodLogs(ctx, pod)
	if err != nil {
		return
	}
	defer rc.Close()
	sc := bufio.NewScanner(rc)
	sc.Buffer(make([]byte, 0, 64*1024), 1024*1024)
	for sc.Scan() {
		select {
		case <-ctx.Done():
			return
		default:
		}
		m := logRe.FindStringSubmatch(sc.Text())
		if m == nil {
			continue
		}
		dur, _ := strconv.ParseFloat(m[6], 64)
		s.agg.AddLog(m[1], m[3], m[2], m[5], m[4], dur*1000)
	}
}
