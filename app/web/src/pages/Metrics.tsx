import { useState } from "react";
import { Gauge, CheckCircle2, AlertTriangle, XCircle, Activity } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { useDebounced } from "@/lib/useDebounced";
import { Target, CatalogMetric, HealthCheck } from "@/lib/types";
import { Panel } from "@/components/ui/Card";
import { Pill, Dot } from "@/components/ui/Pill";
import { Table, TableWrap, Th, Td, Tr } from "@/components/ui/Table";
import { SearchInput } from "@/components/ui/SearchInput";
import { EmptyState } from "@/components/ui/Misc";
import { Grid } from "./_shared";
import { fmtInt, fmtNum, ago } from "@/lib/format";

interface MonitoringResp { targets: Target[]; catalog: CatalogMetric[]; checks: HealthCheck[]; }

function CheckRow({ c }: { c: HealthCheck }) {
  const Icon = c.status === "ok" ? CheckCircle2 : c.status === "warn" ? AlertTriangle : XCircle;
  const color = c.status === "ok" ? "text-success" : c.status === "warn" ? "text-warning" : "text-destructive";
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-muted/30 px-3.5 py-2.5">
      <Icon size={17} className={color} />
      <div className="min-w-0">
        <div className="text-[13px] font-medium">{c.label}</div>
        <div className="truncate text-[11.5px] text-muted-foreground">{c.detail}</div>
      </div>
    </div>
  );
}

export function Metrics() {
  const { data } = usePoll<MonitoringResp>("/api/monitoring");
  const [q, setQ] = useState("");
  const qd = useDebounced(q, 150).toLowerCase();
  const targets = data?.targets ?? [];
  const checks = data?.checks ?? [];
  const catalog = (data?.catalog ?? []).filter(
    (m) => !qd || m.name.toLowerCase().includes(qd) || m.help.toLowerCase().includes(qd) || m.group.toLowerCase().includes(qd)
  );
  const groups = Array.from(new Set(catalog.map((m) => m.group)));
  const targetsUp = targets.filter((t) => t.up).length;

  return (
    <div className="flex flex-col gap-4">
      <Grid cols={2}>
        <Panel title="Scrape targets" subtitle={`CoreDNS Prometheus endpoints (:9153) · ${targetsUp}/${targets.length} up`} icon={<Activity size={15} />} noPad>
          {targets.length === 0 ? (
            <EmptyState title="No targets" hint="No CoreDNS pods discovered to scrape." />
          ) : (
            <TableWrap className="rounded-none border-0 border-t">
              <Table>
                <thead><tr><Th>Target</Th><Th>State</Th><Th>Last scrape</Th><Th>Duration</Th><Th>Samples</Th></tr></thead>
                <tbody>
                  {targets.map((t) => (
                    <Tr key={t.pod}>
                      <Td><div className="font-mono text-[12px]">{t.endpoint}</div><div className="text-[11px] text-muted-foreground">{t.pod}</div></Td>
                      <Td><span className="inline-flex items-center gap-2"><Dot tone={t.up ? "ok" : "err"} />{t.up ? "UP" : "DOWN"}</span></Td>
                      <Td className="tabnums">{t.up ? ago(t.lastScrapeAgeSec) + " ago" : <span className="text-destructive">{t.err || "—"}</span>}</Td>
                      <Td className="tabnums">{t.up ? fmtNum(t.scrapeMs, 1) + " ms" : "—"}</Td>
                      <Td className="tabnums">{t.up ? fmtInt(t.samples) : "—"}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          )}
        </Panel>

        <Panel title="Health checks" subtitle="Automated checkups on the CoreDNS fleet" icon={<CheckCircle2 size={15} />}>
          <div className="flex flex-col gap-2">
            {checks.length === 0 ? <EmptyState title="Running checks…" /> : checks.map((c) => <CheckRow key={c.id} c={c} />)}
          </div>
        </Panel>
      </Grid>

      <Panel
        title="Metric catalog"
        subtitle="Every Prometheus series coredns-ui collects from CoreDNS, with live values"
        icon={<Gauge size={15} />}
        right={<SearchInput value={q} onChange={setQ} placeholder="Filter metrics…" className="w-64" />}
        noPad
      >
        <div className="border-t">
          {groups.length === 0 ? (
            <EmptyState title="No metrics match" />
          ) : (
            groups.map((g) => (
              <div key={g}>
                <div className="bg-muted/30 px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{g}</div>
                <TableWrap className="rounded-none border-0">
                  <Table>
                    <thead><tr><Th className="w-[40%]">Metric</Th><Th>Type</Th><Th>Description</Th><Th className="text-right">Value</Th></tr></thead>
                    <tbody>
                      {catalog.filter((m) => m.group === g).map((m) => (
                        <Tr key={m.name}>
                          <Td className="font-mono text-[12px]">{m.name}</Td>
                          <Td><Pill tone="info">{m.type}</Pill></Td>
                          <Td className="text-muted-foreground">{m.help}</Td>
                          <Td className="text-right font-semibold tabnums">{fmtNum(m.value, 2)}{m.unit ? <span className="ml-1 text-[11px] font-normal text-muted-foreground">{m.unit}</span> : null}</Td>
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                </TableWrap>
              </div>
            ))
          )}
        </div>
      </Panel>
    </div>
  );
}
