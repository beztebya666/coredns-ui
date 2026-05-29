import { Fragment, useMemo, useState } from "react";
import { Network, Copy, Boxes } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { useDebounced } from "@/lib/useDebounced";
import { postJSON } from "@/lib/api";
import { ServicesResp, ServiceItem, QueryResult } from "@/lib/types";
import { Panel } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Select } from "@/components/ui/Select";
import { SearchInput } from "@/components/ui/SearchInput";
import { Segmented } from "@/components/ui/Segmented";
import { Button } from "@/components/ui/Button";
import { Table, TableWrap, Th, Td, Tr } from "@/components/ui/Table";
import { SplitPane } from "@/components/ui/SplitPane";
import { ExportButton } from "@/components/ui/ExportButton";
import { BarList } from "@/components/charts/BarList";
import { EmptyState, Spinner } from "@/components/ui/Misc";
import { Grid } from "./_shared";
import { toast } from "@/lib/toast";
import { fmtInt } from "@/lib/format";
import { CHART } from "@/lib/colors";

const TYPE_TONE: Record<string, any> = { ClusterIP: "info", Headless: "purple", NodePort: "warn", LoadBalancer: "ok", ExternalName: "default" };

export function Services() {
  const [ns, setNs] = useState("__all__");
  const [stype, setStype] = useState("__all__");
  const [q, setQ] = useState("");
  const [view, setView] = useState<"list" | "grouped">("list");
  const qd = useDebounced(q, 250);
  const { data: namespaces } = usePoll<string[]>("/api/namespaces", { interval: 30000 });
  const { data: nsStats } = usePoll<any>("/api/namespaces/stats", { interval: 30000 });
  const nsParam = ns === "__all__" ? "" : ns;
  const path = `/api/services?ns=${encodeURIComponent(nsParam)}&q=${encodeURIComponent(qd)}&limit=300`;
  const { data, isFetching } = usePoll<ServicesResp>(path, { interval: 0 });

  const [picked, setPicked] = useState<ServiceItem | null>(null);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [resolving, setResolving] = useState(false);

  const nsOptions = useMemo(() => [{ label: "All namespaces", value: "__all__" }, ...(namespaces ?? []).map((n) => ({ label: n, value: n }))], [namespaces]);
  const typeOptions = [
    { label: "All types", value: "__all__" }, { label: "ClusterIP", value: "ClusterIP" }, { label: "Headless", value: "Headless" },
    { label: "NodePort", value: "NodePort" }, { label: "LoadBalancer", value: "LoadBalancer" }, { label: "ExternalName", value: "ExternalName" },
  ];

  const all = data?.items ?? [];
  const items = all.filter((s) => (stype === "__all__" ? true : stype === "Headless" ? s.clusterIP === "None" : s.type === stype));

  const groups = useMemo(() => {
    const m: Record<string, ServiceItem[]> = {};
    for (const s of items) (m[s.namespace] ||= []).push(s);
    return Object.entries(m).sort((a, b) => b[1].length - a[1].length);
  }, [items]);

  async function resolve(s: ServiceItem) {
    setPicked(s); setResult(null); setResolving(true);
    try { setResult(await postJSON<QueryResult>("/api/query", { name: s.fqdn, type: "A" })); }
    catch (e: any) { toast.err(e.message, "Resolve failed"); } finally { setResolving(false); }
  }
  const copy = (t: string) => { navigator.clipboard?.writeText(t); toast.ok("Copied " + t); };

  const nsBars = (nsStats?.namespaces ?? []).map((n: any) => ({ label: n.namespace, value: n.services }));
  const typeTotals = useMemo(() => {
    const t: Record<string, number> = {};
    for (const n of nsStats?.namespaces ?? []) for (const [k, v] of Object.entries(n.byType ?? {})) t[k] = (t[k] ?? 0) + (v as number);
    return t;
  }, [nsStats]);

  function svcRow(s: ServiceItem) {
    return (
      <Tr key={s.namespace + "/" + s.name} className={picked?.fqdn === s.fqdn ? "bg-muted/40" : ""}>
        <Td className="font-medium">{s.name}</Td>
        <Td><Pill>{s.namespace}</Pill></Td>
        <Td><Pill tone={TYPE_TONE[s.clusterIP === "None" ? "Headless" : s.type] ?? "default"}>{s.clusterIP === "None" ? "Headless" : s.type}</Pill></Td>
        <Td className="font-mono text-[12px]">{s.clusterIP}</Td>
        <Td className="font-mono text-[11.5px] text-muted-foreground">{s.fqdn}</Td>
        <Td><Button size="sm" variant="outline" onClick={() => resolve(s)}>Resolve</Button></Td>
      </Tr>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Grid cols={3}>
        <Panel className="xl:col-span-2" title="Top namespaces by service count" subtitle={`${fmtInt(nsStats?.namespaces?.length)} namespaces${nsStats?.truncated ? " (sampled)" : ""}`} icon={<Boxes size={15} />}>
          <BarList items={nsBars} top={12} colorFor={(_, i) => CHART[i % CHART.length]} valueFmt={(v) => fmtInt(v)} />
        </Panel>
        <Panel title="Service types" subtitle="Distribution across the cluster">
          <div className="flex flex-col gap-2">
            {Object.entries(typeTotals).sort((a, b) => b[1] - a[1]).map(([t, n]) => (
              <div key={t} className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2">
                <Pill tone={TYPE_TONE[t] ?? "default"}>{t}</Pill>
                <b className="tabnums">{fmtInt(n)}</b>
              </div>
            ))}
            {Object.keys(typeTotals).length === 0 && <div className="text-xs text-muted-foreground">no data</div>}
          </div>
        </Panel>
      </Grid>

      <Panel
        title="Service & DNS explorer"
        subtitle="Live search across cluster Services — each is a DNS name CoreDNS resolves"
        icon={<Network size={15} />}
        right={
          <div className="flex items-center gap-2">
            <Segmented value={view} onChange={setView as any} options={[{ label: "List", value: "list" }, { label: "By namespace", value: "grouped" }]} />
            <Select value={ns} onChange={setNs} options={nsOptions} className="w-40" ariaLabel="Namespace" />
            <Select value={stype} onChange={setStype} options={typeOptions} className="w-36" ariaLabel="Service type" />
            <SearchInput value={q} onChange={setQ} placeholder="Search…" className="w-52" autoFocus />
            <ExportButton rows={items} name="services" columns={[{ key: "name", label: "service" }, { key: "namespace", label: "namespace" }, { key: "type", label: "type" }, { key: "clusterIP", label: "clusterIP" }, { key: "ports", label: "ports" }, { key: "fqdn", label: "fqdn" }]} />
          </div>
        }
        noPad
      >
        <div className="flex items-center gap-3 border-t px-5 py-2.5 text-[12px] text-muted-foreground">
          {isFetching ? <Spinner /> : <Network size={14} />}
          <span>Showing <b className="text-foreground tabnums">{fmtInt(items.length)}</b>{data?.total != null && <> of <b className="text-foreground tabnums">{fmtInt(data.total)}</b> services</>}{data?.truncated && <span className="ml-1 text-warning">· refine to see more</span>}</span>
        </div>

        <SplitPane
          id="services"
          initial={64}
          left={
            <TableWrap className="max-h-[640px] rounded-none border-0 border-t">
              <Table>
                <thead><tr><Th>Service</Th><Th>Namespace</Th><Th>Type</Th><Th>ClusterIP</Th><Th>DNS name</Th><Th></Th></tr></thead>
                <tbody>
                  {items.length === 0 ? (
                    <tr><td colSpan={6}><EmptyState title="No services found" hint="Try a different search, namespace or type." /></td></tr>
                  ) : view === "list" ? (
                    items.map(svcRow)
                  ) : (
                    groups.map(([nsName, svcs]) => (
                      <Fragment key={nsName}>
                        <tr className="bg-muted/40">
                          <Td className="font-semibold">{nsName}</Td>
                          <Td colSpan={5}>
                            <span className="inline-flex items-center gap-2">
                              <Pill tone="info">{svcs.length} services</Pill>
                              {Object.entries(svcs.reduce((a: any, s) => { const t = s.clusterIP === "None" ? "Headless" : s.type; a[t] = (a[t] ?? 0) + 1; return a; }, {})).map(([t, n]: any) => (
                                <span key={t} className="text-[11px] text-muted-foreground">{t} {n}</span>
                              ))}
                            </span>
                          </Td>
                        </tr>
                        {svcs.map(svcRow)}
                      </Fragment>
                    ))
                  )}
                </tbody>
              </Table>
            </TableWrap>
          }
          right={
            <div className="h-full border-t p-4 lg:border-l lg:border-t-0">
            {!picked ? (
              <EmptyState title="Pick a service" hint="Click Resolve on any row to look up its DNS record through CoreDNS." />
            ) : (
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="break-all font-mono text-[12.5px]">{picked.fqdn}</div>
                  <button onClick={() => copy(picked.fqdn)} className="text-muted-foreground hover:text-foreground"><Copy size={14} /></button>
                </div>
                {resolving ? (
                  <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Spinner /> Resolving…</div>
                ) : result ? (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center gap-2">
                      <Pill tone={result.rcode === "NOERROR" ? "ok" : "err"}>{result.rcode}</Pill>
                      <Pill tone="purple">{result.timeMs.toFixed(2)} ms</Pill>
                    </div>
                    {(result.answer ?? []).length === 0 ? (
                      <div className="text-sm text-muted-foreground">No answer records.</div>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        {result.answer.map((a, i) => (
                          <div key={i} className="rounded-md border bg-muted/30 px-3 py-2 font-mono text-[12px]">
                            <span className="text-muted-foreground">{a.type}</span> <b>{a.data}</b>
                            <span className="ml-2 text-[11px] text-muted-foreground">ttl {a.ttl}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            )}
            </div>
          }
        />
      </Panel>
    </div>
  );
}
