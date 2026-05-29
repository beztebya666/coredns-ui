// coredns-ui — a modern observability & management UI for CoreDNS on Kubernetes.
package main

import (
	"context"
	"embed"
	"io/fs"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"coredns-ui/internal/api"
	"coredns-ui/internal/collector"
	"coredns-ui/internal/dnstap"
	"coredns-ui/internal/k8s"
	"coredns-ui/internal/logtap"
)

//go:embed all:web/dist
var webEmbed embed.FS

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func main() {
	addr := env("LISTEN_ADDR", ":8080")
	uiNS := env("UI_NAMESPACE", "coredns-ui")
	interval := 5 * time.Second
	if v := os.Getenv("SCRAPE_INTERVAL"); v != "" {
		if d, err := time.ParseDuration(v); err == nil && d >= time.Second {
			interval = d
		}
	}

	webFS, err := fs.Sub(webEmbed, "web/dist")
	if err != nil {
		log.Fatalf("embed web: %v", err)
	}

	kc, err := k8s.New(uiNS)
	if err != nil {
		log.Fatalf("kubernetes client: %v", err)
	}

	col := collector.New(kc, interval)
	ctx, cancel := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer cancel()
	go col.Run(ctx)

	agg := dnstap.NewAggregator()
	if v := os.Getenv("DNSTAP_BUFFER"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			agg.SetCapacity(n)
		}
	}
	dnstapAddr := env("DNSTAP_ADDR", ":6000")
	go func() {
		log.Printf("dnstap collector listening on %s", dnstapAddr)
		if err := agg.Serve(dnstapAddr); err != nil {
			log.Printf("dnstap: %v", err)
		}
	}()

	srv := &api.Server{KC: kc, Col: col, Web: webFS, Agg: agg, Log: logtap.New(kc, agg)}
	srv.LoadConfig()
	httpSrv := &http.Server{
		Addr:              addr,
		Handler:           srv.Handler(),
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		log.Printf("coredns-ui listening on %s (scrape every %s, ui ns %q)", addr, interval, uiNS)
		if err := httpSrv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("http: %v", err)
		}
	}()

	<-ctx.Done()
	log.Printf("shutting down...")
	shCtx, shCancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer shCancel()
	_ = httpSrv.Shutdown(shCtx)
}
