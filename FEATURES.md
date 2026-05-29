# coredns-ui — feature list

A world-class observability & management console for CoreDNS on Kubernetes.
**100 capabilities across 21 pages.** Stack: Go + dnstap + Prometheus client; React + TS +
Tailwind + Radix + Recharts. Runs against CoreDNS **1.8.6** unchanged.

## Observability (Prometheus-based)
1. **Overview** dashboard — KPI cards (QPS, cache-hit, p99, SERVFAIL) with live sparklines
2. Query-rate time series (queries vs forwarded)
3. Response-code donut — interactive (hover highlights legend, slice expands, no overlapping tooltip)
4. Cache-hit-ratio time series
5. Average-latency time series
6. Health strip (version, replicas, restarts, services, endpoints, uptime, scrape interval)
7. **Traffic** — QPS by response code (stacked area)
8. Query-types breakdown · 9. Top-zones breakdown · 10. Protocol split (UDP/TCP)
11. Latency-distribution histogram
12. **Cache** page — hit ratio + entries over time, hits/misses donut, lifetime stats
13. **Forwarders** — forward-rate series + per-upstream table (requests, latency, rcodes, health)
14. **Latency** — p50/p90/p99 + histogram + avg-latency over time
15. Process metrics — memory, goroutines, CPU

## Metrics & data sources
16. **Metrics** — Prometheus scrape-targets table (per-pod :9153 UP/DOWN, last scrape, duration, samples)
17. Metric catalog (every collected series: type, description, live value), searchable
18. Automated health checks (targets, panics, upstream health, cache effectiveness, p99)
19. **In-cluster Prometheus deployed** (monitoring ns) scraping CoreDNS
20. **Data Sources** — connect a real Prometheus (URL persisted in a ConfigMap), reachability + version
21. **Metric reconciliation** — which metrics exist in Prometheus + value vs the built-in scrape
22. **PromQL explorer** — run instant queries against Prometheus from the UI

## DNS Tracing (dnstap — per-query, deep)
23. **DNS Live** — every query/response streamed from CoreDNS in real time
24. Columns labelled **Client (from)** and **Query (to)** for clarity
25. **Client IP → pod / service / namespace resolution** (so you see *who*, not a bare IP)
26. **Answer source per query: cache / forward / local** (via forwarder correlation)
27. Per-query latency, type, rcode (all codes), proto
28. Filters: namespace, rcode, free-text (name / client IP / pod)
29. **Resolver trace (hop-by-hop)** — reconstructs the search-path walk: every attempted FQDN
    in order, with **timestamp**, rcode, latency, answer count, and the hop where it **resolved**
30. **DNS Insights** — traffic & latency by **namespace / service / client / name**
31. Client rows resolved to pod/namespace
32. **Answer-source donut** (cache vs forward vs local)
33. Response-code donut
34. **Latency heatmap** — namespace × latency-bucket
35. **Switchable tracing source — Off / dnstap / log plugin** (one segmented control; edits the Corefile with a backup and auto-restarts CoreDNS to apply)
36. Works on **CoreDNS 1.8.6** via a unix-socket dnstap transport (no version upgrade required)
36b. **log-plugin mode** — zero-footprint alternative that parses CoreDNS pod stdout: no hostPath, no Deployment patch, works on **any/multi-node** 1.8.6 cluster (trade-off: no cache-vs-forward classification or answer counts; for those, use dnstap)

## Resolver configuration
37. **Resolver** page — CoreDNS upstreams, cluster domain, cache TTL
38. kube-dns ClusterIP
39. Pod resolver (kubelet-injected ndots + search domains)
40. **Linux host /etc/resolv.conf** (read-only hostPath mount) — nameservers + search
41. Live Corefile view

## Discovery & search
42. **Services & DNS** explorer — live, server-side search across Services
43. Namespace filter · 44. Service-type filter (ClusterIP/Headless/NodePort/LB/ExternalName)
45. **Group by namespace** view with per-namespace counts + type chips
46. Top-namespaces-by-service-count chart + cluster-wide service-type distribution
47. Inline DNS resolution of any service (resolve through CoreDNS)
48. **Command palette (⌘K)** — navigation + quick actions
49. Events live search + type filter (All / Warnings / Normal)
50. Cluster inventory at scale — cheap paginated counts (safe at 100k+ services)

## Management & tools
51. **Query tool (dig)** — A/AAAA/CNAME/MX/TXT/SRV/NS/PTR/SOA/CAA/ANY, UDP/TCP, custom server, presets, history
52. **Corefile** editor (live load) · 53. validation · 54. snippet insertion
55. **Versioned history** (ConfigMap) + view + one-click **rollback** · 56. download
57. CoreDNS **rolling restart** · 58. **scaling** (replica +/-)
59. **Zones & Plugins** — structured server-block view with inline plugin docs
60. **Logs** — per-pod viewer, tail size, auto-refresh, level highlighting
61. Pods table with per-pod metrics (queries, memory, version, restarts, age)

## Platform / UX
62. Dark / light theme
63. Production-safe refresh (5s/10s/30s/1m/off, default 10s)
64. **Server-side caching** of hot API-server reads (TTL = scrape interval) — fast UI never amplifies load
65. Chart time-range control (5m/15m/30m/1h)
66. Toast notifications
67. Accessible Radix primitives (Select, Dialog, Tooltip, Switch, Command)
68. **Resizable split panes** (drag the divider to widen/narrow; persisted; double-click to reset) on DNS Live & Services
69. **Responsive** layout — split panes stack on small screens, sidebar collapses
70. **No truncation of critical data** — full names everywhere, with horizontal scroll
71. Self-contained: React SPA embedded in a single Go binary, no external runtime deps
72. Hand-rolled charts (Recharts) with theme-aware colors, no blur/GPU dependency
73. Canvas-free latency heatmap
74. Endpoint-based IP index (refreshed every 60s, capped for scale)
75. Multi-source ready (built-in scraper + Prometheus; tcp:// dnstap path ready for CoreDNS ≥1.9 / multi-node)

## Wave 3 additions
76. **Health & Alerts** page — rules evaluated live (CoreDNS up, p99 latency, SERVFAIL rate, NXDOMAIN ratio, cache hit ratio, upstream health, panics, dnstap stream)
77. **Tunable alert thresholds** persisted in the config ConfigMap
78. **CSV / JSON export** on DNS Insights (by namespace/service/client/name), Events, and Services tables
79. **Drilldown** — click any Insights row to jump to a pre-filtered DNS Live (namespace / client / service / name)
80. **Click-to-filter** — click a client / namespace / service / source / rcode cell in Live to filter instantly
81. **Configurable dnstap retention** (in-memory ring 1k–100k) + one-click **Clear events**
82. dnstap **auto-reconnect** on every redeploy (deploy script bounces CoreDNS when tracing is on)
83. Per-resolution **trace segmentation** (1 lookup = 1 trace, with timestamps, source, and the resolved hop)

## Configuration & policy
84. **Blocklist / RPZ** page — sinkhole domains to NXDOMAIN via a managed Corefile `template` block (begin/end markers, validated, backed up)
85. **Saved PromQL queries** — persist named queries in the config ConfigMap, run them with one-click chips
86. **TLS + basic-auth ingress** — opt-in capability shipped as ready-to-apply manifests (`deploy/security/`), intentionally **not enabled** by default

## Wave 4 — deep analytics, drilldowns & tooling (to 100)
87. **Search-path efficiency** analytics — avg attempts per lookup, wasted (search-domain) lookups, % with a miss, and unresolved count, derived from the dnstap ring
88. **AAAA (IPv6) overhead** metric — how many AAAA lookups returned no usable address (common k8s waste)
89. **Top NXDOMAIN names** explorer — which names fail most, with totals; click → pre-filtered Live
90. **Top SERVFAIL names** explorer — upstream/zone failures, same drilldown
91. **Sample-client → pod resolution** on problem names (turns a bare offender IP into who/where)
92. **NodeLocal DNSCache awareness** — detects the `node-local-dns` DaemonSet, per-node coverage, image & rollout (Resolver page)
93. **Per-pod drilldown drawer** — click a CoreDNS pod for identity, live per-pod metrics (requests, cache-hit, memory, goroutines, CPU, panics) and a log tail
94. **Per-pod scrape-health diagnostics** — scrape time, sample count, last-scrape age, and surfaced scrape errors
95. **Corefile doctor** — best-practice plugin checks (errors/health/ready/prometheus/cache/loop/reload/loadbalance/log) with a coverage score + one-click insert
96. **Corefile revision diff** — line-level (LCS) diff of any saved revision vs the current editor, with +/− stats
97. **Config bundle export** — download the Corefile + UI settings as one portable JSON
98. **Inline educational "(i)" tooltips** — explain ndots/hop counts, answer source, and the search-path math right where you read the data
99. **Keyboard-shortcuts help overlay** — press `?` for the shortcut map
100. **Pause-on-hover** for the live query table — auto-refresh freezes while you read/click a row

## Roadmap (beyond 100)
- Alert webhooks (Slack / generic) when a rule fires
- Multi-cluster / multi-node dnstap via tcp:// transport (CoreDNS ≥ 1.9)
- One-click NodeLocal DNSCache install helper
