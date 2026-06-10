// Pristine demo dataset for coredns-ui — a realistic Kubernetes CoreDNS deployment:
// cluster info, the two CoreDNS pods, services, zones, blocklist, upstreams, the
// Corefile + history, events, alerts and a live query feed.
/* eslint-disable @typescript-eslint/no-explicit-any */

const COREFILE = `.:53 {
    errors
    health { lameduck 5s }
    ready
    kubernetes cluster.local in-addr.arpa ip6.arpa {
        pods insecure
        fallthrough in-addr.arpa ip6.arpa
        ttl 30
    }
    prometheus :9153
    forward . /etc/resolv.conf {
        max_concurrent 1000
    }
    cache 30
    loop
    reload
    loadbalance
}

internal.acme.io:53 {
    file /etc/coredns/zones/internal.acme.io.db
    log
}
`;

export function buildSeed() {
  const services = [
    ["kubernetes", "default", "ClusterIP", "10.96.0.1", "443/TCP", 1],
    ["kube-dns", "kube-system", "ClusterIP", "10.96.0.10", "53/UDP,53/TCP,9153/TCP", 2],
    ["web", "default", "ClusterIP", "10.96.42.10", "80/TCP", 3],
    ["api", "default", "ClusterIP", "10.96.42.20", "8080/TCP", 2],
    ["postgres", "default", "ClusterIP", "10.96.42.30", "5432/TCP", 1],
    ["redis", "default", "ClusterIP", "10.96.42.40", "6379/TCP", 1],
    ["grafana", "monitoring", "ClusterIP", "10.96.50.10", "3000/TCP", 1],
    ["prometheus", "monitoring", "ClusterIP", "10.96.50.20", "9090/TCP", 1],
    ["ingress-nginx", "ingress-nginx", "LoadBalancer", "10.96.60.10", "80/TCP,443/TCP", 2],
    ["argocd-server", "argocd", "ClusterIP", "10.96.70.10", "80/TCP,443/TCP", 1],
    ["jaeger-query", "observability", "ClusterIP", "10.96.80.10", "16686/TCP", 1],
    ["minio", "storage", "ClusterIP", "10.96.90.10", "9000/TCP", 4],
  ].map(([name, ns, type, ip, ports, eps]) => ({ name, namespace: ns, type, clusterIP: ip, ports, fqdn: `${name}.${ns}.svc.cluster.local`, endpoints: eps as number }));

  const pods = [
    { name: "coredns-787d4945fb-abcde", namespace: "kube-system", node: "node-1", ip: "10.244.0.12", phase: "Running", ready: true, restarts: 0, image: "registry.k8s.io/coredns/coredns:v1.11.1", ageSec: 6 * 86400, startTime: new Date(Date.now() - 6 * 86400_000).toISOString() },
    { name: "coredns-787d4945fb-fghij", namespace: "kube-system", node: "node-2", ip: "10.244.1.9", phase: "Running", ready: true, restarts: 1, image: "registry.k8s.io/coredns/coredns:v1.11.1", ageSec: 6 * 86400, startTime: new Date(Date.now() - 6 * 86400_000).toISOString() },
  ];

  return {
    cluster: { k8sVersion: "v1.29.4", nodes: 3, nodesReady: 3, namespaces: 9, services: services.length, endpoints: 38, pods: 47, podsRunning: 46 },
    coredns: { version: "1.11.1", desiredReplicas: 2, readyReplicas: 2, availableReplicas: 2, pods: 2, healthyPods: 2, restarts: 1 },
    // base rates the server jitters around for the live dashboards
    base: { qps: 1840, nxdomain: 0.06, servfail: 0.004, cacheHit: 0.87, p50: 0.6, p90: 2.1, p99: 8.4, mem: 78 * 1024 * 1024, goroutines: 142 },
    pods,
    services,
    events: [
      { type: "Normal", reason: "Scheduled", object: "pod/coredns-787d4945fb-fghij", message: "Successfully assigned kube-system/coredns to node-2", count: 1, component: "default-scheduler", ageSec: 6 * 86400, lastSeen: new Date(Date.now() - 6 * 86400_000).toISOString() },
      { type: "Normal", reason: "Pulled", object: "pod/coredns-787d4945fb-fghij", message: "Container image already present on machine", count: 1, component: "kubelet", ageSec: 6 * 86400, lastSeen: "" },
      { type: "Warning", reason: "Unhealthy", object: "pod/coredns-787d4945fb-fghij", message: "Readiness probe failed: HTTP probe failed with statuscode: 503", count: 2, component: "kubelet", ageSec: 5 * 86400, lastSeen: new Date(Date.now() - 5 * 86400_000).toISOString() },
      { type: "Normal", reason: "ScalingReplicaSet", object: "deployment/coredns", message: "Scaled up replica set coredns-787d4945fb to 2", count: 1, component: "deployment-controller", ageSec: 6 * 86400, lastSeen: "" },
      { type: "Normal", reason: "ConfigChanged", object: "configmap/coredns", message: "Corefile reloaded (plugin/reload)", count: 3, component: "coredns", ageSec: 2 * 3600, lastSeen: new Date(Date.now() - 2 * 3600_000).toISOString() },
      { type: "Warning", reason: "Forward", object: "pod/coredns-787d4945fb-abcde", message: "plugin/forward: 1.1.1.1:53 had 4 consecutive failures", count: 4, component: "coredns", ageSec: 40 * 60, lastSeen: new Date(Date.now() - 40 * 60_000).toISOString() },
    ],
    zones: [
      { name: "internal.acme.io", type: "file", records: [
        { name: "internal.acme.io.", type: "SOA", ttl: 3600, data: "ns1.acme.io. admin.acme.io. 2026061001 7200 3600 1209600 300" },
        { name: "internal.acme.io.", type: "NS", ttl: 3600, data: "ns1.acme.io." },
        { name: "app.internal.acme.io.", type: "A", ttl: 300, data: "10.0.5.20" },
        { name: "db.internal.acme.io.", type: "A", ttl: 300, data: "10.0.5.30" },
        { name: "grafana.internal.acme.io.", type: "CNAME", ttl: 300, data: "ingress.internal.acme.io." },
        { name: "ingress.internal.acme.io.", type: "A", ttl: 60, data: "10.0.5.10" },
      ] },
      { name: "cluster.local", type: "kubernetes", records: [] },
    ],
    blocklist: [
      { domain: "ads.doubleclick.net", source: "stevenblack/hosts", hits: 12483 },
      { domain: "telemetry.example.com", source: "manual", hits: 842 },
      { domain: "tracking.badsite.io", source: "stevenblack/hosts", hits: 5120 },
      { domain: "malware.evil.test", source: "abuse.ch", hits: 17 },
    ],
    upstreams: [
      { to: "/etc/resolv.conf", requests: 184_220, byRcode: { NOERROR: 178_900, NXDOMAIN: 5100, SERVFAIL: 220 }, failures: 220, avgMs: 1.8, healthy: true },
      { to: "8.8.8.8:53", requests: 42_110, byRcode: { NOERROR: 41_500, NXDOMAIN: 600, SERVFAIL: 10 }, failures: 10, avgMs: 12.4, healthy: true },
      { to: "1.1.1.1:53", requests: 38_440, byRcode: { NOERROR: 37_900, NXDOMAIN: 520, SERVFAIL: 20 }, failures: 24, avgMs: 9.7, healthy: false },
    ],
    corefile: COREFILE,
    corefileHistory: [
      { id: "h3", ts: new Date(Date.now() - 2 * 3600_000).toISOString(), author: "demo", size: COREFILE.length, note: "add internal.acme.io zone" },
      { id: "h2", ts: new Date(Date.now() - 3 * 86400_000).toISOString(), author: "alice", size: 420, note: "bump cache TTL to 30s" },
      { id: "h1", ts: new Date(Date.now() - 9 * 86400_000).toISOString(), author: "carol", size: 380, note: "initial" },
    ],
    alerts: [
      { id: "a1", severity: "warning", title: "Upstream 1.1.1.1 unhealthy", detail: "4 consecutive forward failures in the last 40m", ts: new Date(Date.now() - 40 * 60_000).toISOString(), active: true },
      { id: "a2", severity: "info", title: "Corefile reloaded", detail: "plugin/reload picked up a new Corefile", ts: new Date(Date.now() - 2 * 3600_000).toISOString(), active: false },
    ],
    alertConfig: { nxdomainRatePct: 20, servfailRatePct: 2, p99LatencyMs: 50, cacheHitMinPct: 60, upstreamFailures: 3 },
    namespaces: ["default", "kube-system", "monitoring", "ingress-nginx", "argocd", "observability", "storage", "kube-public", "kube-node-lease"],
    dnsSourceMode: "log",
    dnsBufferCap: 100000,
    datasources: [{ id: "prom", name: "in-cluster Prometheus", type: "prometheus", url: "http://prometheus.monitoring.svc:9090", default: true, reachable: true }],
    queryTypes: ["A", "AAAA", "CNAME", "PTR", "SRV", "TXT", "MX", "NS", "SOA"],
  };
}
