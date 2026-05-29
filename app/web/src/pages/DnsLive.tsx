import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Radar, Route, ArrowRight, ArrowLeft, Trash2, X, Info } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { getJSON, postJSON } from "@/lib/api";
import { Panel } from "@/components/ui/Card";
import { Pill, Dot } from "@/components/ui/Pill";
import { Select } from "@/components/ui/Select";
import { Segmented } from "@/components/ui/Segmented";
import { SearchInput } from "@/components/ui/SearchInput";
import { Button } from "@/components/ui/Button";
import { Table, TableWrap, Th, Td, Tr } from "@/components/ui/Table";
import { SplitPane } from "@/components/ui/SplitPane";
import { Tooltip } from "@/components/ui/Tooltip";
import { EmptyState, Spinner } from "@/components/ui/Misc";
import { toast } from "@/lib/toast";
import { rcodeColor } from "@/lib/colors";
import { fmtClock, ago } from "@/lib/format";

function latTone(ms: number) {
  if (ms < 2) return "text-success";
  if (ms < 20) return "text-warning";
  return "text-destructive";
}
function RcodePill({ c }: { c: string }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: rcodeColor(c) + "22", color: rcodeColor(c) }}>{c}</span>;
}
const SRC: Record<string, any> = { cache: "ok", forward: "warn", local: "purple" };
function SourceBadge({ s }: { s: string }) {
  return <Pill tone={SRC[s] ?? "default"}>{s || "—"}</Pill>;
}

const SOURCE_WHY =
  "Tracing source — how the live query stream is captured:\n\n" +
  "• Off — no tracer attached. CoreDNS runs untouched.\n\n" +
  "• dnstap — full fidelity. CoreDNS streams structured events over a unix socket: per-query latency, cache vs forward vs local source, and answer counts. Needs the dnstap directive + a shared hostPath socket, so CoreDNS is restarted to apply (single-node hostPath).\n\n" +
  "• log plugin — zero-footprint. Parses CoreDNS pod stdout, so it works on any 1.8.6 cluster (incl. multi-node) with no hostPath and no Deployment patch — only the log directive. Trade-off: it can't tell cache from forward and has no answer counts.";

const TRACE_WHY =
  "Why this many hops?\n" +
  "• ndots:5 — a name with fewer than 5 dots is first tried with each kubelet-injected search domain (<ns>.svc.cluster.local, svc.cluster.local, cluster.local), then as the absolute name.\n" +
  "• glibc resolves A and AAAA in parallel, so the whole walk runs twice.\n" +
  "So attempts ≈ (search domains + 1) × 2 families. A NOERROR with 0 answers is NODATA (e.g. no AAAA) — not a usable answer, so the walk continues until a record is returned.";

function hopWhy(h: any, i: number): string {
  const n = String(h.name || "").replace(/\.$/, "");
  const kind = /(\.|^)(svc\.)?cluster\.local$/.test(n)
    ? "Search-domain attempt — the resolver appended a kubelet search domain."
    : "Absolute name (FQDN) — tried after the search domains (or once the ndots threshold is met).";
  let outcome: string;
  if (h.rcode === "NXDOMAIN") outcome = "NXDOMAIN — this name does not exist; the resolver moves on to the next candidate.";
  else if (h.rcode === "NOERROR" && (h.answers || 0) === 0) outcome = `NODATA — the name exists but has no ${h.qtype} record. Not a usable address, so the resolver keeps going.`;
  else if (h.rcode === "NOERROR") outcome = `Resolved — ${h.answers} ${h.qtype} record(s) returned. This is the answer the app uses.`;
  else outcome = h.rcode;
  return `Attempt #${i + 1} · ${h.qtype} query\n${kind}\n${outcome}`;
}

export function DnsLive() {
  const { data: status, refetch: refetchStatus } = usePoll<any>("/api/dns/status", { interval: 5000 });
  const { data: namespaces } = usePoll<string[]>("/api/namespaces", { interval: 30000 });
  const [sp] = useSearchParams();
  const [ns, setNs] = useState(() => sp.get("ns") || "__all__");
  const [rcode, setRcode] = useState(() => sp.get("rcode") || "__all__");
  const [source, setSource] = useState(() => sp.get("source") || "__all__");
  const [q, setQ] = useState(() => sp.get("q") || "");
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<any>(null);
  const [trace, setTrace] = useState<any>(null);

  const [paused, setPaused] = useState(false);
  const v = (x: string) => (x === "__all__" ? "" : x);
  const path = `/api/dns/live?limit=400&ns=${encodeURIComponent(v(ns))}&rcode=${encodeURIComponent(v(rcode))}&source=${encodeURIComponent(v(source))}&q=${encodeURIComponent(q)}`;
  const { data: events } = usePoll<any[]>(path, { interval: paused ? 0 : 2000 });
  const activeFilters = [ns, rcode, source].filter((x) => x !== "__all__").length + (q ? 1 : 0);

  async function clearBuffer() {
    if (!confirm("Clear all buffered events and reset counters?")) return;
    try { await postJSON("/api/dns/clear", {}); toast.ok("Buffer cleared"); refetchStatus(); } catch (e: any) { toast.err(e.message); }
  }
  async function setBuffer(capacity: string) {
    try { await postJSON("/api/dns/buffer", { capacity: Number(capacity) }); toast.ok("Retention set to " + Number(capacity).toLocaleString() + " events"); refetchStatus(); } catch (e: any) { toast.err(e.message); }
  }
  function resetFilters() { setNs("__all__"); setRcode("__all__"); setSource("__all__"); setQ(""); }

  const { data: src, refetch: refetchSrc } = usePoll<any>("/api/dns/source", { interval: 5000 });
  const mode: string = src?.mode ?? "off";
  const receiving = status?.receiving;

  async function setMode(m: string) {
    if (m === mode) return;
    if (m === "off" && !confirm("Stop tracing? CoreDNS will be restarted to remove the dnstap/log directive.")) return;
    setBusy(true);
    try {
      await postJSON("/api/dns/source", { mode: m });
      toast.ok(
        m === "off" ? "Tracing stopped — CoreDNS restarting" : `Tracing source set to ${m} — CoreDNS restarting`,
        "tracing",
      );
      setTimeout(() => { refetchStatus(); refetchSrc(); }, 1800);
    } catch (e: any) { toast.err(e.message); } finally { setBusy(false); }
  }
  async function openTrace(ev: any) {
    setSel(ev); setTrace(null);
    try { setTrace(await getJSON(`/api/dns/trace?client=${encodeURIComponent(ev.client)}&name=${encodeURIComponent(ev.name)}&limit=12`)); }
    catch (e: any) { toast.err(e.message); }
  }

  const nsOptions = useMemo(() => [{ label: "All namespaces", value: "__all__" }, ...(namespaces ?? []).map((n) => ({ label: n, value: n }))], [namespaces]);
  const rcOptions = [{ label: "All rcodes", value: "__all__" }, ...["NOERROR", "NXDOMAIN", "SERVFAIL", "REFUSED", "FORMERR", "NOTIMP"].map((r) => ({ label: r, value: r }))];
  const srcOptions = [{ label: "All sources", value: "__all__" }, { label: "cache", value: "cache" }, { label: "forward", value: "forward" }, { label: "local", value: "local" }];
  const bufOptions = ["1000", "5000", "10000", "20000", "50000", "100000"].map((n) => ({ label: Number(n).toLocaleString(), value: n }));

  const who = (e: any) => (e.clientName ? `${e.clientName}${e.clientNs ? " · " + e.clientNs : ""}` : "");

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="DNS tracing"
        subtitle="Every query/response streamed from CoreDNS — who asked, what for, from cache or upstream, with latency"
        icon={<Radar size={15} />}
        right={
          <div className="flex items-center gap-2">
            {busy && <Spinner />}
            <span className="text-[11px] font-medium text-muted-foreground">Source</span>
            <Segmented<string>
              value={mode}
              onChange={setMode}
              options={[{ label: "Off", value: "off" }, { label: "dnstap", value: "dnstap" }, { label: "log plugin", value: "log" }]}
            />
            <Tooltip content={<div className="max-w-sm whitespace-pre-line text-left leading-relaxed">{SOURCE_WHY}</div>}>
              <span className="cursor-help text-muted-foreground/70 hover:text-foreground"><Info size={13} /></span>
            </Tooltip>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <span className="inline-flex items-center gap-2 text-sm"><Dot tone={mode !== "off" ? (receiving ? "ok" : "default") : "err"} pulse={receiving} />
              {mode === "off" ? "Tracing off" : (receiving ? `Receiving events · ${mode}` : `Enabled (${mode}) — awaiting events`)}</span>
            <Stat k="Events captured" v={(status?.totalEvents ?? 0).toLocaleString()} title="Total queries observed since start or last clear" />
            <Stat k="Buffered" v={`${(status?.buffered ?? 0).toLocaleString()} / ${(status?.capacity ?? 0).toLocaleString()}`} title="Events kept in memory (the ring buffer) for Live & Trace. Oldest drop out once full." />
            {status?.lastEventAgeSec >= 0 && <Stat k="Last event" v={ago(status.lastEventAgeSec) + " ago"} title="Time since the most recent captured query" />}
            {mode === "log"
              ? <span className="text-[11px] text-muted-foreground" title="Parsed from CoreDNS pod stdout (the log plugin) — no hostPath or Deployment patch needed">source: CoreDNS pod logs</span>
              : mode === "dnstap"
                ? <span className="text-[11px] text-muted-foreground" title="The unix socket CoreDNS streams dnstap into">socket {status?.target}</span>
                : null}
          </div>
          <div className="flex flex-wrap items-center gap-2.5 border-t pt-3 text-[12px]">
            <span className="text-muted-foreground">Retention (in-memory ring):</span>
            <Select value={String(status?.capacity ?? 5000)} onChange={setBuffer} options={bufOptions} className="h-8 w-32" ariaLabel="Buffer size" />
            <Button size="sm" variant="danger" onClick={clearBuffer}><Trash2 size={13} /> Clear events</Button>
            <span className="text-muted-foreground/70">In-memory only (no disk). Live/Trace/Insights read this ring; for long-term history use the Prometheus data source.</span>
          </div>
        </div>
      </Panel>

      <Panel
        title="Live queries"
        icon={<Radar size={15} />}
        right={
          <div className="flex items-center gap-2">
            {paused && <Pill tone="warn" title="Auto-refresh paused while hovering the table">paused</Pill>}
            <Select value={ns} onChange={setNs} options={nsOptions} className="w-40" ariaLabel="Namespace" />
            <Select value={source} onChange={setSource} options={srcOptions} className="w-32" ariaLabel="Source" />
            <Select value={rcode} onChange={setRcode} options={rcOptions} className="w-32" ariaLabel="Rcode" />
            <SearchInput value={q} onChange={setQ} placeholder="name, client IP or pod…" className="w-56" />
            {activeFilters > 0 && <Button size="sm" variant="ghost" onClick={resetFilters} title="Clear filters"><X size={14} /> {activeFilters}</Button>}
          </div>
        }
        noPad
      >
        <SplitPane
          id="dnslive"
          initial={62}
          left={
            <TableWrap
              className="max-h-[640px] rounded-none border-0 border-t"
              onMouseEnter={() => setPaused(true)}
              onMouseLeave={() => setPaused(false)}
            >
              <Table>
                <thead><tr>
                  <Th>Time</Th>
                  <Th><span className="inline-flex items-center gap-1"><ArrowLeft size={11} />Client (from)</span></Th>
                  <Th><span className="inline-flex items-center gap-1"><ArrowRight size={11} />Query (to)</span></Th>
                  <Th>Type</Th><Th>Source</Th><Th>Rcode</Th><Th className="text-right">Latency</Th>
                </tr></thead>
                <tbody>
                  {!events || events.length === 0 ? (
                    <tr><td colSpan={7}><EmptyState icon={<Radar size={26} />} title={mode !== "off" ? "Waiting for DNS traffic…" : "Pick a tracing source to see live queries"} hint={mode !== "off" ? "Generate lookups in the cluster." : "Choose dnstap (full detail) or log plugin (no hostPath) above."} /></td></tr>
                  ) : (
                    events.map((e, i) => (
                      <Tr key={i} onClick={() => openTrace(e)} className={sel === e ? "bg-muted/40" : ""}>
                        <Td className="whitespace-nowrap font-mono text-[11.5px] text-muted-foreground">{fmtClock(e.ts)}</Td>
                        <Td>
                          <div className="cursor-pointer font-mono text-[12px] hover:underline" title="Filter by this client" onClick={(ev) => { ev.stopPropagation(); setQ(e.client); }}>{e.client}</div>
                          {who(e) && <div className="cursor-pointer text-[11px] text-primary hover:underline" onClick={(ev) => { ev.stopPropagation(); setQ(e.client); }}>{who(e)}</div>}
                        </Td>
                        <Td>
                          <div className="font-mono text-[12px] break-all">{e.name}</div>
                          {(e.namespace || e.service) && <div className="mt-0.5 flex flex-wrap gap-1">
                            {e.service && <span className="cursor-pointer" title="Search this service" onClick={(ev) => { ev.stopPropagation(); setQ(e.service); }}><Pill tone="info">{e.service}</Pill></span>}
                            {e.namespace && <span className="cursor-pointer" title="Filter by namespace" onClick={(ev) => { ev.stopPropagation(); setNs(e.namespace); }}><Pill>{e.namespace}</Pill></span>}
                          </div>}
                        </Td>
                        <Td><Pill>{e.qtype}</Pill></Td>
                        <Td><span className="cursor-pointer" title="Filter by source" onClick={(ev) => { ev.stopPropagation(); setSource(e.source); }}><SourceBadge s={e.source} /></span></Td>
                        <Td><span className="cursor-pointer" title="Filter by rcode" onClick={(ev) => { ev.stopPropagation(); setRcode(e.rcode); }}><RcodePill c={e.rcode} /></span></Td>
                        <Td className={"whitespace-nowrap text-right font-semibold tabnums " + latTone(e.latencyMs)}>{e.latencyMs.toFixed(2)} ms</Td>
                      </Tr>
                    ))
                  )}
                </tbody>
              </Table>
            </TableWrap>
          }
          right={
            <div className="h-full border-t p-4 lg:border-l lg:border-t-0">
            <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><Route size={15} className="text-muted-foreground" /> Resolver trace</div>
            {!sel ? (
              <EmptyState title="Pick a query" hint="Click a row to reconstruct the resolver search-path walk (hop by hop, with timestamps and source)." />
            ) : !trace ? (
              <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Spinner /> Building trace…</div>
            ) : trace.length === 0 ? (
              <div className="text-sm text-muted-foreground">No related attempts in the live buffer.</div>
            ) : (
              <div className="flex max-h-[600px] flex-col gap-4 overflow-auto pr-1">
                {trace.map((g: any, gi: number) => (
                  <div key={gi}>
                    <div className="mb-1.5 text-[12px] text-muted-foreground">
                      <span className="font-mono text-foreground/80">{fmtClock(g.ts)}</span>
                      <span> · </span>
                      {g.clientName ? <span className="text-primary">{g.clientName}{g.clientNs ? " · " + g.clientNs : ""}</span> : <span className="font-mono">{g.client}</span>}
                      <span> → </span><b className="font-mono text-foreground">{g.base}</b>
                      <span> · {g.attempts} attempts · {g.totalMs.toFixed(2)} ms · </span>
                      {g.resolvedAt >= 0
                        ? <span className="text-success">✓ resolved (hop {g.resolvedAt + 1})</span>
                        : <span className="text-destructive">✗ unresolved</span>}
                      <Tooltip content={<div className="max-w-xs whitespace-pre-line text-left leading-relaxed">{TRACE_WHY}</div>}>
                        <span className="ml-1 inline-flex cursor-help align-[-2px] text-muted-foreground/60 hover:text-foreground"><Info size={12} /></span>
                      </Tooltip>
                    </div>
                    <div className="flex flex-col gap-1">
                      {g.hops.map((h: any, hi: number) => (
                        <div key={hi} className={"rounded-md border px-2.5 py-1.5 " + (g.resolvedAt === hi ? "border-success/50 bg-success/10" : "border-border/60")}>
                          <div className="flex items-center gap-2">
                            <span className="w-4 flex-none text-center text-[10px] text-muted-foreground">{hi + 1}</span>
                            <span className="flex-1 break-all font-mono text-[12px]">{h.name}</span>
                            {h.qtype && <Pill>{h.qtype}</Pill>}
                            <RcodePill c={h.rcode} />
                            <span className={"flex-none tabnums text-[12px] " + latTone(h.latencyMs)}>{h.latencyMs.toFixed(2)}ms</span>
                            <Tooltip content={<div className="max-w-xs whitespace-pre-line text-left leading-relaxed">{hopWhy(h, hi)}</div>}>
                              <span className="flex-none cursor-help text-muted-foreground/60 hover:text-foreground"><Info size={12} /></span>
                            </Tooltip>
                          </div>
                          <div className="ml-6 mt-0.5 flex items-center gap-3 text-[10.5px] text-muted-foreground">
                            <span className="font-mono">{fmtClock(h.ts)}</span>
                            {h.rcode === "NOERROR" && (h.answers || 0) === 0 && <span className="text-warning">NODATA (no {h.qtype})</span>}
                            {h.answers > 0 && <span>{h.answers} answer{h.answers > 1 ? "s" : ""}</span>}
                            {g.resolvedAt === hi && <span className="text-success">✓ resolved here</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
            </div>
          }
        />
      </Panel>
    </div>
  );
}

function Stat({ k, v, title }: { k: string; v: any; title?: string }) {
  return <span title={title} className="cursor-default"><span className="text-[11px] text-muted-foreground">{k}: </span><b className="tabnums">{v}</b></span>;
}
