import { BarChart3, Boxes, Network, Users, Globe2, Database, Route, ShieldAlert, Info } from "lucide-react";
import { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { usePoll } from "@/lib/usePoll";
import { Panel } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Tooltip } from "@/components/ui/Tooltip";
import { Table, TableWrap, Th, Td, Tr } from "@/components/ui/Table";
import { Donut } from "@/components/charts/Donut";
import { Heatmap } from "@/components/charts/Heatmap";
import { EmptyState } from "@/components/ui/Misc";
import { ExportButton } from "@/components/ui/ExportButton";
import { Grid, Stat } from "./_shared";
import { rcodeColor } from "@/lib/colors";
import { fmtInt, fmtNum } from "@/lib/format";

interface Row { key: string; count: number; avgMs: number; errors: number; nx: number; name?: string; namespace?: string; }

const EXPORT_COLS = [
  { key: "key", label: "key" }, { key: "name", label: "pod" }, { key: "namespace", label: "namespace" },
  { key: "count", label: "queries" }, { key: "avgMs", label: "avgMs" }, { key: "nx", label: "nxdomain" }, { key: "errors", label: "errors" },
];

function RowsTable({ title, icon, rows, keyHead, showName, exportName, link }: {
  title: string; icon: ReactNode; rows: Row[]; keyHead: string; showName?: boolean; exportName: string; link?: (r: Row) => string;
}) {
  const navigate = useNavigate();
  return (
    <Panel title={title} icon={icon} noPad right={<ExportButton rows={rows ?? []} columns={EXPORT_COLS} name={exportName} />}>
      <TableWrap className="max-h-[380px] rounded-none border-0 border-t">
        <Table>
          <thead><tr><Th>{keyHead}</Th><Th className="text-right">Queries</Th><Th className="text-right">Avg</Th><Th className="text-right">NXDOMAIN</Th><Th className="text-right">Errors</Th></tr></thead>
          <tbody>
            {(!rows || rows.length === 0) ? (
              <tr><td colSpan={5} className="py-8 text-center text-sm text-muted-foreground">no data yet</td></tr>
            ) : rows.map((r) => (
              <Tr key={r.key} onClick={link ? () => navigate(link(r)) : undefined}>
                <Td>
                  <div className="font-mono text-[12px] break-all">{r.key || "—"}</div>
                  {showName && r.name && <div className="text-[11px] text-primary">{r.name}{r.namespace ? " · " + r.namespace : ""}</div>}
                </Td>
                <Td className="text-right tabnums">{fmtInt(r.count)}</Td>
                <Td className="text-right tabnums">{fmtNum(r.avgMs, 2)}ms</Td>
                <Td className="text-right tabnums">{r.nx ? <Pill tone="warn">{fmtInt(r.nx)}</Pill> : <span className="text-muted-foreground">0</span>}</Td>
                <Td className="text-right tabnums">{r.errors ? <Pill tone="err">{fmtInt(r.errors)}</Pill> : <span className="text-muted-foreground">0</span>}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </TableWrap>
    </Panel>
  );
}

const SRC_COLOR: Record<string, string> = { cache: "#34d399", forward: "#f5b740", local: "#a78bfa" };

const SEARCH_WHY =
  "Search-path efficiency — derived from the dnstap ring by grouping each app lookup (one getaddrinfo) into a single resolution:\n\n" +
  "• Avg attempts / lookup — how many DNS queries one name actually costs. With ndots:5 a short name is tried against each search domain (+ absolute), and glibc runs A & AAAA in parallel, so a value near 6–8 is normal; higher means wasted round-trips.\n" +
  "• Wasted lookups — every query beyond the first in a resolution: pure search-domain overhead. Lower ndots or using FQDNs (trailing dot) cuts this.\n" +
  "• Unresolved — resolutions that never returned a usable answer (real failures, or NODATA-only like missing AAAA).";

interface PRow { name: string; count: number; total: number; sample: string; sampleLabel?: string; sampleNs?: string; }

function ProblemTable({ title, tone, rows, label }: { title: string; tone: "warn" | "err"; rows: PRow[]; label: string }) {
  const navigate = useNavigate();
  const cols = [
    { key: "name", label: "name" }, { key: "count", label: label }, { key: "total", label: "total" },
    { key: "sample", label: "sampleClient" }, { key: "sampleLabel", label: "samplePod" },
  ];
  return (
    <Panel title={title} icon={<ShieldAlert size={15} />} noPad right={<ExportButton rows={rows ?? []} columns={cols} name={"dns-" + label} />}>
      <TableWrap className="max-h-[340px] rounded-none border-0 border-t">
        <Table>
          <thead><tr><Th>Name</Th><Th className="text-right">{label}</Th><Th className="text-right">Total</Th><Th>A recent client</Th></tr></thead>
          <tbody>
            {(!rows || rows.length === 0) ? (
              <tr><td colSpan={4} className="py-8 text-center text-sm text-muted-foreground">none — clean 👍</td></tr>
            ) : rows.map((r) => (
              <Tr key={r.name} onClick={() => navigate("/dns/live?q=" + encodeURIComponent(r.name))}>
                <Td><div className="font-mono text-[12px] break-all">{r.name}</div></Td>
                <Td className="text-right tabnums"><Pill tone={tone}>{fmtInt(r.count)}</Pill></Td>
                <Td className="text-right tabnums text-muted-foreground">{fmtInt(r.total)}</Td>
                <Td>
                  <div className="font-mono text-[11.5px]">{r.sample || "—"}</div>
                  {r.sampleLabel && <div className="text-[11px] text-primary">{r.sampleLabel}{r.sampleNs ? " · " + r.sampleNs : ""}</div>}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </TableWrap>
    </Panel>
  );
}

export function DnsInsights() {
  const { data } = usePoll<any>("/api/dns/stats", { interval: 3000 });
  const { data: an } = usePoll<any>("/api/dns/analytics", { interval: 5000 });
  const total = data?.total ?? 0;
  const sp = an?.searchPath;
  const aaaa = an?.aaaa;
  const rcodes = Object.entries(data?.byRcode ?? {}).filter(([, v]) => (v as number) > 0).map(([k, v]) => ({ name: k || "OTHER", value: v as number, color: rcodeColor(k) }));
  const sources = Object.entries(data?.bySource ?? {}).filter(([, v]) => (v as number) > 0).map(([k, v]) => ({ name: k || "?", value: v as number, color: SRC_COLOR[k] ?? "#94a3b8" }));
  const hm = data?.heatmap ?? { namespaces: [], bounds: [], rows: [] };

  if (total === 0) {
    return <Panel title="DNS insights" icon={<BarChart3 size={15} />}><EmptyState icon={<BarChart3 size={26} />} title="No dnstap data yet" hint="Enable DNS tracing on the DNS Live page, then generate some lookups." /></Panel>;
  }

  return (
    <div className="flex flex-col gap-4">
      {sp && (
        <Panel
          title="Search-path efficiency"
          subtitle="How much each app lookup really costs — and how much is wasted on ndots search-domain misses"
          icon={<Route size={15} />}
          right={
            <Tooltip content={<div className="max-w-md whitespace-pre-line text-left leading-relaxed">{SEARCH_WHY}</div>}>
              <span className="inline-flex cursor-help items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"><Info size={13} /> how it's computed</span>
            </Tooltip>
          }
        >
          <Grid cols={4}>
            <Stat label="Avg attempts / lookup" value={fmtNum(sp.avgAttempts, 1)} sub={`${fmtInt(sp.resolutions)} resolutions, ${fmtInt(sp.totalAttempts)} queries`} />
            <Stat label="Wasted lookups" value={fmtInt(sp.wastedLookups)} sub={`${fmtNum(sp.missPct, 0)}% of lookups hit ≥1 NXDOMAIN`} />
            <Stat label="Unresolved" value={fmtInt(sp.unresolved)} sub="no usable answer (failure / NODATA)" />
            <Stat label="AAAA (IPv6) overhead" value={aaaa && aaaa.total > 0 ? fmtNum(aaaa.wastePct, 0) + "%" : "—"} sub={aaaa ? `${fmtInt(aaaa.waste)} of ${fmtInt(aaaa.total)} AAAA gave no address` : ""} />
          </Grid>
        </Panel>
      )}
      <Grid cols={2}>
        <Panel title="Response codes" subtitle={`${fmtInt(total)} traced queries`}>
          <Donut data={rcodes} centerLabel="queries" />
        </Panel>
        <Panel title="Answer source" subtitle="Where each answer came from" icon={<Database size={15} />}>
          <Donut data={sources} centerLabel="answers" />
        </Panel>
      </Grid>
      <Panel title="Latency heatmap" subtitle="Per-namespace response-time distribution (darker = more queries)" icon={<BarChart3 size={15} />}>
        <Heatmap names={hm.namespaces} bounds={hm.bounds} rows={hm.rows} />
      </Panel>
      <Grid cols={2}>
        <RowsTable title="By namespace" icon={<Boxes size={15} />} rows={data?.byNamespace} keyHead="Namespace" exportName="dns-by-namespace"
          link={(r) => "/dns/live?ns=" + encodeURIComponent(r.key)} />
        <RowsTable title="By service" icon={<Network size={15} />} rows={data?.byService} keyHead="Service" exportName="dns-by-service"
          link={(r) => "/dns/live?q=" + encodeURIComponent(String(r.key).split(".")[0])} />
      </Grid>
      <Grid cols={2}>
        <RowsTable title="Top clients" icon={<Users size={15} />} rows={data?.byClient} keyHead="Client IP" showName exportName="dns-by-client"
          link={(r) => "/dns/live?q=" + encodeURIComponent(r.key)} />
        <RowsTable title="Top names" icon={<Globe2 size={15} />} rows={data?.byName} keyHead="Query name" exportName="dns-by-name"
          link={(r) => "/dns/live?q=" + encodeURIComponent(r.key)} />
      </Grid>
      {an && (
        <Grid cols={2}>
          <ProblemTable title="Top NXDOMAIN names" tone="warn" label="nxdomain" rows={an.nxdomainNames ?? []} />
          <ProblemTable title="Top SERVFAIL names" tone="err" label="servfail" rows={an.servfailNames ?? []} />
        </Grid>
      )}
    </div>
  );
}
