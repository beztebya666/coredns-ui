import { useState } from "react";
import { Plug, Activity, Database, CheckCircle2, XCircle, RefreshCw, Play, Bookmark, X } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { getJSON, postJSON } from "@/lib/api";
import { Panel } from "@/components/ui/Card";
import { Pill, Dot } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { SearchInput } from "@/components/ui/SearchInput";
import { Table, TableWrap, Th, Td, Tr } from "@/components/ui/Table";
import { EmptyState, Spinner } from "@/components/ui/Misc";
import { Grid } from "./_shared";
import { toast } from "@/lib/toast";
import { fmtInt, fmtNum, ago } from "@/lib/format";

export function DataSources() {
  const { data: ds, refetch } = usePoll<any>("/api/datasources", { interval: 10000 });
  const direct = ds?.directScrape ?? {};
  const prom = ds?.prometheus ?? {};
  const [url, setUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [rec, setRec] = useState<any>(null);
  const [recLoading, setRecLoading] = useState(false);
  const [q, setQ] = useState("");
  const [expr, setExpr] = useState("sum(rate(coredns_dns_requests_total[5m]))");
  const [qres, setQres] = useState<any>(null);
  const [qbusy, setQbusy] = useState(false);

  const { data: saved, refetch: refetchSaved } = usePoll<any[]>("/api/prometheus/saved", { interval: 0 });

  async function runQuery(ex?: string) {
    const query = ex ?? expr;
    setQbusy(true);
    try { setQres(await getJSON("/api/prometheus/query?q=" + encodeURIComponent(query))); }
    catch (e: any) { toast.err(e.message, "Query failed"); } finally { setQbusy(false); }
  }
  async function saveQuery() {
    const name = prompt("Save this query as:", "");
    if (!name) return;
    const next = [...(saved || []).filter((x) => x.name !== name), { name, expr }];
    try { await postJSON("/api/prometheus/saved", { queries: next }); toast.ok("Saved «" + name + "»"); refetchSaved(); }
    catch (e: any) { toast.err(e.message); }
  }
  async function delQuery(name: string) {
    const next = (saved || []).filter((x) => x.name !== name);
    try { await postJSON("/api/prometheus/saved", { queries: next }); refetchSaved(); } catch (e: any) { toast.err(e.message); }
  }
  const metricLabel = (m: any) => {
    if (!m) return "";
    const name = m.__name__ ?? "";
    const labels = Object.entries(m).filter(([k]) => k !== "__name__").map(([k, v]) => `${k}="${v}"`).join(", ");
    return labels ? `${name}{${labels}}` : name;
  };

  // initialise url field from server once
  if (url === "" && prom.url) setUrl(prom.url);

  async function save() {
    setSaving(true);
    try {
      const r = await postJSON("/api/datasources/prometheus", { url });
      if (r.configured && r.reachable) toast.ok("Connected" + (r.version ? " · Prometheus " + r.version : ""), "Prometheus");
      else if (r.configured) toast.err(r.error || "Not reachable", "Prometheus");
      else toast.ok("Prometheus disabled");
      refetch();
    } catch (e: any) { toast.err(e.message); } finally { setSaving(false); }
  }
  async function reconcile() {
    setRecLoading(true);
    try { setRec(await getJSON("/api/prometheus/reconcile")); }
    catch (e: any) { toast.err(e.message, "Reconcile failed"); } finally { setRecLoading(false); }
  }

  const recRows = (rec?.metrics ?? []).filter((m: any) => !q || m.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="flex flex-col gap-4">
      <Grid cols={2}>
        <Panel title="Built-in scraper" subtitle="coredns-ui scrapes CoreDNS :9153 directly — always on" icon={<Activity size={15} />}>
          <div className="flex items-center gap-2"><Dot tone={direct.healthy ? "ok" : "err"} pulse={direct.healthy} /><span className="text-sm font-medium">{direct.healthy ? "Active" : "Degraded"}</span></div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <KV k="Scrape interval" v={(direct.intervalSec ?? "—") + "s"} />
            <KV k="Targets up" v={`${direct.up ?? 0} / ${direct.targets ?? 0}`} />
            <KV k="Collector uptime" v={ago(direct.collectorUptimeSec)} />
            <KV k="Source" v="in-cluster pods" />
          </div>
        </Panel>

        <Panel title="Prometheus" subtitle="Optionally read live values from a real Prometheus & reconcile metrics" icon={<Database size={15} />}>
          <div className="flex items-center gap-2">
            {prom.configured
              ? prom.reachable
                ? <Pill tone="ok"><CheckCircle2 size={13} /> connected{prom.version ? " · " + prom.version : ""}</Pill>
                : <Pill tone="err"><XCircle size={13} /> unreachable</Pill>
              : <Pill tone="warn">not configured</Pill>}
          </div>
          <div className="mt-4 flex items-end gap-2">
            <label className="flex flex-1 flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
              Prometheus base URL
              <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://prometheus.monitoring.svc:9090"
                className="h-9 rounded-md border bg-muted/40 px-3 text-[13px] outline-none focus:border-primary focus:ring-2 focus:ring-ring/40" />
            </label>
            <Button variant="primary" onClick={save} disabled={saving}>{saving ? <Spinner /> : <Plug size={15} />} Save</Button>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Poll interval matches the scraper ({prom.pollIntervalSec ?? "—"}s). Leave empty to disable. The UI queries
            the Prometheus HTTP API (<span className="font-mono">/api/v1/query</span>) and reconciles it against the built-in scrape.
          </p>
        </Panel>
      </Grid>

      <Panel
        title="Metric reconciliation"
        subtitle="Which CoreDNS metrics exist in Prometheus, and how their values compare to the direct scrape"
        icon={<RefreshCw size={15} />}
        right={
          <div className="flex items-center gap-2">
            {rec && <SearchInput value={q} onChange={setQ} placeholder="Filter…" className="w-48" />}
            <Button onClick={reconcile} disabled={recLoading || !prom.configured}>{recLoading ? <Spinner /> : <RefreshCw size={15} />} Reconcile</Button>
          </div>
        }
        noPad
      >
        {!prom.configured ? (
          <div className="border-t"><EmptyState icon={<Database size={26} />} title="Connect Prometheus first" hint="Set a Prometheus URL above, then run reconciliation to compare metrics." /></div>
        ) : !rec ? (
          <div className="border-t"><EmptyState title="Run a reconciliation" hint="Click Reconcile to query Prometheus for every CoreDNS metric coredns-ui tracks." /></div>
        ) : (
          <div className="border-t">
            <div className="flex items-center gap-2 px-5 py-2.5 text-[12px] text-muted-foreground">
              <b className="text-success">{rec.present}</b> of <b className="text-foreground">{rec.total}</b> metrics present in Prometheus <span className="text-muted-foreground/60">@ {rec.url}</span>
            </div>
            <TableWrap className="rounded-none border-0">
              <Table>
                <thead><tr><Th className="w-[42%]">Metric</Th><Th>Type</Th><Th>In Prometheus</Th><Th className="text-right">Prometheus value</Th><Th className="text-right">Scrape value</Th></tr></thead>
                <tbody>
                  {recRows.map((m: any) => (
                    <Tr key={m.name}>
                      <Td className="font-mono text-[12px]">{m.name}</Td>
                      <Td><Pill tone="info">{m.type}</Pill></Td>
                      <Td>{m.present ? <Pill tone="ok">present</Pill> : <Pill tone="err">missing</Pill>}</Td>
                      <Td className="text-right tabnums">{m.present ? fmtNum(m.promValue, 2) : "—"}</Td>
                      <Td className="text-right tabnums text-muted-foreground">{fmtNum(m.scrapeValue, 2)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          </div>
        )}
      </Panel>

      <Panel title="PromQL explorer" subtitle="Run an instant query against the connected Prometheus" icon={<Play size={15} />}>
        <div className="flex items-end gap-2">
          <input value={expr} onChange={(e) => setExpr(e.target.value)} onKeyDown={(e) => e.key === "Enter" && runQuery()} spellCheck={false}
            className="h-9 flex-1 rounded-md border bg-muted/40 px-3 font-mono text-[13px] outline-none focus:border-primary focus:ring-2 focus:ring-ring/40" />
          <Button variant="primary" onClick={() => runQuery()} disabled={qbusy || !prom.configured}>{qbusy ? <Spinner /> : <Play size={15} />} Run</Button>
          <Button onClick={saveQuery} disabled={!prom.configured} title="Save this query"><Bookmark size={14} /> Save</Button>
        </div>
        {(saved || []).length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-muted-foreground">Saved:</span>
            {(saved || []).map((sq: any) => (
              <span key={sq.name} className="inline-flex items-center gap-1 rounded-full border bg-muted/40 px-2.5 py-1 text-[11.5px]">
                <button className="hover:text-foreground" title={sq.expr} onClick={() => { setExpr(sq.expr); runQuery(sq.expr); }}>{sq.name}</button>
                <button className="text-muted-foreground/60 hover:text-destructive" onClick={() => delQuery(sq.name)}><X size={11} /></button>
              </span>
            ))}
          </div>
        )}
        {qres && (
          <div className="mt-3">
            {(qres.result ?? []).length === 0 ? (
              <div className="text-sm text-muted-foreground">Empty result.</div>
            ) : (
              <TableWrap>
                <Table>
                  <thead><tr><Th>Series</Th><Th className="text-right">Value</Th></tr></thead>
                  <tbody>
                    {qres.result.map((r: any, i: number) => (
                      <Tr key={i}>
                        <Td className="font-mono text-[12px]">{metricLabel(r.metric)}</Td>
                        <Td className="text-right font-semibold tabnums">{r.value?.[1]}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </TableWrap>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}

function KV({ k, v }: { k: string; v: any }) {
  return <div><div className="text-[11.5px] text-muted-foreground">{k}</div><div className="mt-0.5 text-[15px] font-semibold tabnums">{v}</div></div>;
}
