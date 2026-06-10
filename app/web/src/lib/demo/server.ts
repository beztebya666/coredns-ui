// In-browser "server" for the coredns-ui demo. Reads come from the seeded DB with
// live jitter (qps/latency wobble, a fresh DNS feed each poll); writes mutate it.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { getDB, saveDB } from "./db";

const realFetch = window.fetch.bind(window);
const db = () => getDB() as any;
const jit = (v: number, pct = 0.08) => Math.round(v * (1 + (Math.random() * 2 - 1) * pct));
const startedAt = Date.now();
const uptime = () => Math.round((Date.now() - startedAt) / 1000) + 5 * 86400;

const DOMAINS = ["kubernetes.default.svc.cluster.local", "web.default.svc.cluster.local", "api.default.svc.cluster.local", "postgres.default.svc.cluster.local", "grafana.monitoring.svc.cluster.local", "github.com", "registry.k8s.io", "ads.doubleclick.net", "app.internal.acme.io", "1.0.0.10.in-addr.arpa", "redis.default.svc.cluster.local"];
const QTYPES = ["A", "AAAA", "SRV", "PTR", "AAAA", "A", "A"];
const RCODES = ["NOERROR", "NOERROR", "NOERROR", "NOERROR", "NXDOMAIN", "NOERROR", "SERVFAIL"];

function liveEvents(limit: number, filters: { ns?: string; rcode?: string; q?: string }) {
  const out: any[] = [];
  const now = Date.now();
  for (let i = 0; i < Math.min(limit, 120); i++) {
    const d = DOMAINS[Math.floor(Math.random() * DOMAINS.length)];
    const blocked = d === "ads.doubleclick.net";
    const rcode = blocked ? "NXDOMAIN" : RCODES[Math.floor(Math.random() * RCODES.length)];
    const ev = { id: now - i * 137, ts: new Date(now - i * (200 + Math.random() * 400)).toISOString(), name: d, qtype: QTYPES[Math.floor(Math.random() * QTYPES.length)], rcode, client: "10.244." + (i % 3) + "." + (10 + (i % 40)), proto: Math.random() > 0.2 ? "udp" : "tcp", durationMs: +(Math.random() * 6 + 0.2).toFixed(2), source: "log", namespace: ["default", "kube-system", "monitoring"][i % 3], cached: !blocked && Math.random() > 0.2, blocked, upstream: blocked ? "" : "/etc/resolv.conf" };
    if (filters.rcode && ev.rcode !== filters.rcode) continue;
    if (filters.ns && ev.namespace !== filters.ns) continue;
    if (filters.q && !ev.name.includes(filters.q)) continue;
    out.push(ev);
  }
  return out;
}

function overview() {
  const d = db(); const b = d.base;
  return {
    coredns: d.coredns,
    rates: { qps: jit(b.qps), nxdomainPct: +(b.nxdomain * 100).toFixed(2), servfailPct: +(b.servfail * 100).toFixed(3), cacheHitPct: +(b.cacheHit * 100).toFixed(1) },
    latency: { p50: +jit(b.p50 * 1000, 0.1) / 1000, p90: +(b.p90).toFixed(2), p99: +jit(b.p99 * 100, 0.15) / 100, avgMs: 1.4 },
    cache: { hitRatio: b.cacheHit, hits: jit(1_200_000, 0.02), misses: jit(180_000, 0.05), entries: jit(4200, 0.03), size: 4200 },
    totals: { requests: jit(8_900_000, 0.01), responses: jit(8_900_000, 0.01), blocked: jit(43_000, 0.02) },
    process: { memBytes: jit(b.mem, 0.04), goroutines: jit(b.goroutines, 0.1), cpuSeconds: jit(48210, 0.01), openFds: 41, uptimeSec: uptime() },
    cluster: d.cluster,
    scrapeIntervalSec: 15,
    collectorUptimeSec: uptime(),
  };
}

function metrics() {
  const d = db();
  const ups: Record<string, any> = {};
  for (const u of d.upstreams) ups[u.to] = u;
  return {
    ts: Date.now(),
    requestsByType: { A: jit(980_000), AAAA: jit(610_000), SRV: jit(210_000), PTR: jit(140_000), TXT: jit(22_000), MX: jit(8000) },
    responsesByRcode: { NOERROR: jit(8_300_000, 0.01), NXDOMAIN: jit(520_000, 0.03), SERVFAIL: jit(34_000, 0.05), REFUSED: jit(1200) },
    requestsByProto: { udp: jit(8_100_000, 0.01), tcp: jit(800_000, 0.02) },
    requestsByZone: { "cluster.local.": jit(7_400_000, 0.01), ".": jit(1_400_000, 0.02), "internal.acme.io.": jit(120_000, 0.03), "in-addr.arpa.": jit(90_000) },
    cache: { hits: jit(1_200_000, 0.02), misses: jit(180_000, 0.05), requests: jit(1_380_000, 0.02), entries: jit(4200, 0.03) },
    forward: { requests: jit(264_000, 0.02), byRcode: { NOERROR: jit(258_000), NXDOMAIN: jit(6000), SERVFAIL: jit(250) }, upstreams: ups },
    histogram: { buckets: [0.5, 1, 2, 4, 8, 16, 32, 64].map((le) => ({ le, count: jit(Math.round(9_000_000 * Math.min(1, le / 12)), 0.01) })), sum: 5_400_000, count: 8_900_000, p50: 0.6, p90: 2.1, p99: 8.4 },
    pods: d.pods.map((p: any, i: number) => ({ name: p.name, ip: p.ip, metrics: { up: true, version: d.coredns.version, requestsTotal: jit(4_400_000 + i * 100000, 0.01), memBytes: jit(d.base.mem, 0.04), goroutines: jit(d.base.goroutines, 0.08), cpuSeconds: jit(24000, 0.01) }, scrapeMs: +(Math.random() * 8 + 2).toFixed(1), samples: 320 })),
    panics: 0,
  };
}

function timeseries() {
  const n = 60, intervalSec = 15, now = Math.floor(Date.now() / 1000);
  const ts: number[] = [], qps: number[] = [], p99: number[] = [], cache: number[] = [], nx: number[] = [];
  const b = db().base;
  for (let i = n - 1; i >= 0; i--) { ts.push(now - i * intervalSec); qps.push(jit(b.qps, 0.12)); p99.push(+(jit(b.p99 * 100, 0.2) / 100).toFixed(2)); cache.push(+(b.cacheHit * 100 + (Math.random() * 4 - 2)).toFixed(1)); nx.push(jit(110, 0.3)); }
  return { intervalSec, ts, series: { qps, p99LatencyMs: p99, cacheHitPct: cache, nxdomainPerSec: nx } };
}

type H = (q: URLSearchParams, body: any) => any;
const routes: [string, RegExp, H][] = [];
const on = (m: string, re: RegExp, h: H) => routes.push([m, re, h]);

on("GET", /^\/api\/overview$/, () => overview());
on("GET", /^\/api\/cluster$/, () => db().cluster);
on("GET", /^\/api\/metrics$/, () => metrics());
on("GET", /^\/api\/monitoring$/, () => metrics());
on("GET", /^\/api\/timeseries$/, () => timeseries());
on("GET", /^\/api\/pods$/, () => db().pods);
on("GET", /^\/api\/pods\/detail$/, (q) => { const p = db().pods.find((x: any) => x.name === q.get("pod")) || db().pods[0]; return { ...p, metrics: metrics().pods.find((m: any) => m.name === p.name), conditions: [{ type: "Ready", status: "True" }, { type: "ContainersReady", status: "True" }] }; });
on("GET", /^\/api\/pods\/logs$/, () => ({ lines: [".:53", "[INFO] plugin/reload: Running configuration SHA512 = a1b2…", "[INFO] CoreDNS-1.11.1", "[INFO] linux/amd64, go1.21, ", "[INFO] plugin/ready: Still waiting on: \"kubernetes\"", "[INFO] 10.244.0.5:43210 - 51234 \"A IN web.default.svc.cluster.local. udp 51 false 512\" NOERROR qr,aa,rd 106 0.000431s"] }));
on("GET", /^\/api\/services$/, () => ({ items: db().services, total: db().services.length, scanned: db().services.length, truncated: false }));
on("GET", /^\/api\/events$/, () => db().events);
on("GET", /^\/api\/zones$/, () => db().zones);
on("POST", /^\/api\/zones$/, (_q, b) => { if (b?.zone) db().zones.push({ name: b.zone, type: "file", records: [] }); saveDB(); return { ok: true }; });
on("GET", /^\/api\/blocklist$/, () => ({ items: db().blocklist, total: db().blocklist.length })),
on("POST", /^\/api\/blocklist$/, (_q, b) => { if (b?.domain) db().blocklist.unshift({ domain: b.domain, source: "manual", hits: 0 }); saveDB(); return { ok: true }; });
on("DELETE", /^\/api\/blocklist$/, (q) => { const d = db(); d.blocklist = d.blocklist.filter((x: any) => x.domain !== q.get("domain")); saveDB(); return { ok: true }; });
on("GET", /^\/api\/resolver$/, () => ({ upstreams: db().upstreams, policy: "sequential", maxConcurrent: 1000 }));
on("GET", /^\/api\/forwarders$/, () => ({ upstreams: db().upstreams }));
on("GET", /^\/api\/corefile$/, () => ({ content: db().corefile, valid: true, source: "configmap/coredns", updatedAt: db().corefileHistory[0]?.ts }));
on("PUT", /^\/api\/corefile$/, (_q, b) => { const d = db(); if (b?.content) { d.corefile = b.content; d.corefileHistory.unshift({ id: "h" + (d.corefileHistory.length + 1), ts: new Date().toISOString(), author: "demo", size: b.content.length, note: b.note || "edit via demo" }); } saveDB(); return { ok: true, reloaded: true }; });
on("POST", /^\/api\/corefile\/validate$/, (_q, b) => ({ ok: true, valid: true, blocks: ((b?.content || db().corefile).match(/\{/g) || []).length, message: "Corefile is valid" }));
on("GET", /^\/api\/corefile\/history$/, () => db().corefileHistory);
on("POST", /^\/api\/corefile\/rollback$/, () => ({ ok: true }));
on("GET", /^\/api\/corefile\/doctor$/, () => ({ checks: [{ id: "ready", label: "ready plugin present", status: "ok", detail: "endpoints will report readiness" }, { id: "cache", label: "cache enabled", status: "ok", detail: "cache 30 (TTL 30s)" }, { id: "forward", label: "upstream health", status: "warn", detail: "1.1.1.1 had recent failures" }, { id: "loop", label: "loop detection", status: "ok", detail: "no forwarding loops" }, { id: "reload", label: "auto-reload", status: "ok", detail: "reload directive present" }] }));
on("GET", /^\/api\/alerts$/, () => ({ items: db().alerts, active: db().alerts.filter((a: any) => a.active).length }));
on("GET", /^\/api\/alerts\/config$/, () => db().alertConfig);
on("PUT", /^\/api\/alerts\/config$/, (_q, b) => { Object.assign(db().alertConfig, b || {}); saveDB(); return db().alertConfig; });
on("GET", /^\/api\/namespaces$/, () => db().namespaces);
on("GET", /^\/api\/namespaces\/stats$/, () => db().namespaces.map((n: string, i: number) => ({ namespace: n, queries: jit(200000 / (i + 1), 0.1), services: Math.max(1, 6 - i) })));
on("GET", /^\/api\/querytypes$/, () => db().queryTypes);
on("POST", /^\/api\/query$/, (_q, b) => digResult((b?.name || b?.q || "web.default.svc.cluster.local"), (b?.type || "A")));
on("GET", /^\/api\/query$/, (q) => digResult(q.get("name") || "web.default.svc.cluster.local", q.get("type") || "A"));
on("GET", /^\/api\/dns\/live$/, (q) => liveEvents(Number(q.get("limit")) || 200, { ns: q.get("ns") || undefined, rcode: q.get("rcode") || undefined, q: q.get("q") || undefined }));
on("GET", /^\/api\/dns\/stats$/, () => ({ total: jit(8_900_000, 0.01), blocked: jit(43_000), nxdomain: jit(520_000), byType: metrics().requestsByType, byRcode: metrics().responsesByRcode, topClients: [{ ip: "10.244.0.5", queries: jit(180000) }, { ip: "10.244.1.9", queries: jit(120000) }] }));
on("GET", /^\/api\/dns\/status$/, () => ({ receiving: db().dnsSourceMode !== "off", mode: db().dnsSourceMode, buffered: jit(48000, 0.1), capacity: db().dnsBufferCap, dropped: 0 }));
on("GET", /^\/api\/dns\/source$/, () => ({ mode: db().dnsSourceMode, available: ["off", "log", "dnstap"] }));
on("POST", /^\/api\/dns\/source$/, (_q, b) => { if (b?.mode) db().dnsSourceMode = b.mode; saveDB(); return { ok: true, mode: db().dnsSourceMode }; });
on("POST", /^\/api\/dns\/buffer$/, (_q, b) => { if (b?.capacity) db().dnsBufferCap = b.capacity; saveDB(); return { ok: true, capacity: db().dnsBufferCap }; });
on("POST", /^\/api\/dns\/clear$/, () => ({ ok: true, cleared: true }));
on("GET", /^\/api\/dns\/analytics$/, () => ({ topNames: DOMAINS.slice(0, 8).map((name, i) => ({ key: name, count: jit(200000 / (i + 1), 0.1) })), topClients: [{ key: "10.244.0.5", count: jit(180000) }, { key: "10.244.1.9", count: jit(120000) }], byRcode: metrics().responsesByRcode, byType: metrics().requestsByType, nxdomains: DOMAINS.slice(7).map((name) => ({ key: name, count: jit(4000, 0.2) })) }));
on("GET", /^\/api\/dns\/trace$/, (q) => ({ name: q.get("q") || "web.default.svc.cluster.local", steps: [{ plugin: "kubernetes", action: "matched cluster.local", ms: 0.2 }, { plugin: "cache", action: "miss", ms: 0.05 }, { plugin: "forward", action: "→ /etc/resolv.conf", ms: 1.6 }], rcode: "NOERROR" }));
on("GET", /^\/api\/datasources$/, () => db().datasources);
on("GET", /^\/api\/datasources\/prometheus$/, () => db().datasources[0]);
on("POST", /^\/api\/prometheus\/query$/, () => ({ status: "success", data: { resultType: "vector", result: [{ metric: { __name__: "coredns_dns_requests_total" }, value: [Date.now() / 1000, String(jit(8900000)) ] }] } }));
on("GET", /^\/api\/v1\/query$/, () => ({ status: "success", data: { resultType: "vector", result: [] } }));
on("GET", /^\/api\/prometheus\/saved$/, () => [{ id: "q1", name: "QPS by pod", expr: "sum(rate(coredns_dns_requests_total[5m])) by (pod)" }, { id: "q2", name: "Cache hit ratio", expr: "coredns_cache_hits_total / coredns_dns_requests_total" }]);
on("POST", /^\/api\/prometheus\/reconcile$/, () => ({ ok: true }));
on("GET", /^\/api\/health$/, () => ({ ok: true, status: "healthy" }));
on("POST", /^\/api\/restart$/, () => ({ ok: true, restarted: true }));
on("POST", /^\/api\/scale$/, (_q, b) => { const c = db().coredns; if (b?.replicas != null) { c.desiredReplicas = b.replicas; c.readyReplicas = b.replicas; c.availableReplicas = b.replicas; c.pods = b.replicas; } saveDB(); return { ok: true, replicas: c.desiredReplicas }; });
on("GET", /^\/api\/export$/, () => ({ corefile: db().corefile, zones: db().zones, exportedAt: new Date().toISOString() }));
on("GET", /^\/api\/nodelocal$/, () => ({ enabled: false, message: "NodeLocal DNSCache not detected in this cluster" }));

function digResult(name: string, type: string): any {
  const fqdn = name.endsWith(".") ? name : name + ".";
  const blocked = name.includes("doubleclick") || name.includes("badsite");
  const answer = blocked ? [] : [{ name: fqdn, ttl: 30, type, class: "IN", data: type === "AAAA" ? "fd00::42" : "10.96.42.10" }];
  return { server: "10.96.0.10:53", proto: "udp", question: fqdn, qtype: type, rcode: blocked ? "NXDOMAIN" : "NOERROR", timeMs: +(Math.random() * 3 + 0.3).toFixed(2), answer, authority: [], additional: [], flags: ["qr", "aa", "rd", "ra"], msgSize: blocked ? 51 : 106, raw: `;; QUESTION SECTION:\n;${fqdn}\t\tIN\t${type}\n\n;; ANSWER SECTION:\n${answer.map((a) => `${a.name}\t${a.ttl}\tIN\t${a.type}\t${a.data}`).join("\n")}` };
}

export async function demoFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.toString() : (input as Request).url;
  const method = (init?.method || (typeof input !== "string" && !(input instanceof URL) ? (input as Request).method : "GET") || "GET").toUpperCase();
  const u = new URL(raw, location.origin);
  if (!u.pathname.startsWith("/api/")) return realFetch(input, init);
  let body: any; if (init?.body && typeof init.body === "string") { try { body = JSON.parse(init.body); } catch { /* */ } }
  await new Promise((r) => setTimeout(r, 40 + Math.random() * 80));
  for (const [m, re, h] of routes) {
    if (m !== method || !re.test(u.pathname)) continue;
    let out: any; try { out = h(u.searchParams, body); } catch (e) { return json({ error: String(e) }, 500); }
    return json(out, 200);
  }
  console.warn("[demo] unhandled", method, u.pathname);
  return json(method === "GET" ? [] : { ok: true }, 200);
}
function json(d: any, status: number) { return new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json" } }); }
