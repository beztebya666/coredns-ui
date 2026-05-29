import { useState } from "react";
import { Boxes, Minus, Plus, RotateCw, Cpu, MemoryStick, Server } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { postJSON } from "@/lib/api";
import { Overview, PodInfo, Metrics } from "@/lib/types";
import { Panel } from "@/components/ui/Card";
import { Pill, Dot } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { Table, TableWrap, Th, Td, Tr } from "@/components/ui/Table";
import { Stat, Grid } from "./_shared";
import { toast } from "@/lib/toast";
import { fmtBytes, fmtInt, fmtNum, ago } from "@/lib/format";

export function Pods() {
  const { data: ov, refetch } = usePoll<Overview>("/api/overview");
  const { data: pods } = usePoll<PodInfo[]>("/api/pods");
  const { data: m } = usePoll<Metrics>("/api/metrics");
  const [sel, setSel] = useState<string | null>(null);
  const cd = ov?.coredns;
  const desired = cd?.desiredReplicas ?? 0;

  async function scale(target: number) {
    if (target < 0) return;
    try { await postJSON("/api/scale", { replicas: target }); toast.ok("Scaled to " + target); refetch(); } catch (e: any) { toast.err(e.message); }
  }
  async function restart() {
    if (!confirm("Rolling restart of CoreDNS?")) return;
    try { await postJSON("/api/restart", {}); toast.ok("Restart triggered"); } catch (e: any) { toast.err(e.message); }
  }

  const pm: Record<string, any> = {};
  (m?.pods ?? []).forEach((p) => (pm[p.name] = p.metrics));
  const aggMem = (m?.pods ?? []).reduce((a, p) => a + (p.metrics?.memBytes ?? 0), 0);
  const aggGor = (m?.pods ?? []).reduce((a, p) => a + (p.metrics?.goroutines ?? 0), 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title="Deployment" icon={<Boxes size={15} />}>
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Replicas</span>
            <div className="flex items-center gap-2">
              <Button size="icon" onClick={() => scale(desired - 1)}><Minus size={16} /></Button>
              <span className="w-8 text-center text-[20px] font-bold tabnums">{desired}</span>
              <Button size="icon" onClick={() => scale(desired + 1)}><Plus size={16} /></Button>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Ready / Available</span>
            <span className="tabnums">{cd?.readyReplicas ?? 0} / {cd?.availableReplicas ?? 0}</span>
          </div>
          <div className="my-4 border-t" />
          <Button variant="danger" className="w-full justify-center" onClick={restart}><RotateCw size={15} /> Rolling restart</Button>
        </Panel>
        <div className="xl:col-span-2">
          <Grid cols={3}>
            <Stat label="Queries / sec" value={fmtNum(ov?.rates?.qps ?? 0)} />
            <Stat label="Memory (sum)" value={fmtBytes(aggMem)} />
            <Stat label="Goroutines" value={fmtInt(aggGor)} />
          </Grid>
        </div>
      </div>

      <Panel title="CoreDNS pods" subtitle="Click a pod for live metrics, scrape health & logs" noPad>
        <TableWrap className="rounded-none border-0 border-t">
          <Table>
            <thead><tr><Th>Pod</Th><Th>Node</Th><Th>Pod IP</Th><Th>Ready</Th><Th>Restarts</Th><Th>Age</Th><Th>Queries</Th><Th>Memory</Th><Th>Version</Th></tr></thead>
            <tbody>
              {(pods ?? []).map((p) => {
                const met = pm[p.name] ?? {};
                return (
                  <Tr key={p.name} onClick={() => setSel(p.name)}>
                    <Td className="font-mono text-[12px]">{p.name}</Td>
                    <Td>{p.node}</Td>
                    <Td className="font-mono text-[12px]">{p.ip}</Td>
                    <Td>{p.ready ? <Pill tone="ok">Ready</Pill> : <Pill tone="warn">NotReady</Pill>}</Td>
                    <Td className="tabnums">{p.restarts}</Td>
                    <Td>{ago(p.ageSec)}</Td>
                    <Td className="tabnums">{fmtInt(met.requestsTotal ?? 0)}</Td>
                    <Td className="tabnums">{fmtBytes(met.memBytes ?? 0)}</Td>
                    <Td><Pill>{met.version || p.image?.split(":").pop() || "?"}</Pill></Td>
                  </Tr>
                );
              })}
              {(!pods || pods.length === 0) && <tr><td colSpan={9} className="py-10 text-center text-sm text-muted-foreground">No CoreDNS pods.</td></tr>}
            </tbody>
          </Table>
        </TableWrap>
      </Panel>

      <PodDrawer pod={sel} onClose={() => setSel(null)} />
    </div>
  );
}

function PodDrawer({ pod, onClose }: { pod: string | null; onClose: () => void }) {
  const { data: det } = usePoll<any>(`/api/pods/detail?pod=${encodeURIComponent(pod ?? "")}`, { enabled: !!pod, interval: 5000 });
  const p = det?.pod;
  const met = det?.metrics?.metrics;
  const scrape = det?.metrics;
  const hitRatio = met && (met.cacheHits + met.cacheMisses) > 0 ? (met.cacheHits / (met.cacheHits + met.cacheMisses)) * 100 : null;
  return (
    <Drawer open={!!pod} onClose={onClose} icon={<Boxes size={18} />} title={pod ?? ""} subtitle={p ? `${p.node} · ${p.ip}` : "loading…"}>
      {!det ? (
        <div className="py-8 text-center text-sm text-muted-foreground">loading…</div>
      ) : (
        <div className="flex flex-col gap-5">
          <div>
            <SecTitle icon={<Server size={14} />}>Identity</SecTitle>
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-[13px]">
              <KV k="Phase"><span className="inline-flex items-center gap-1.5"><Dot tone={p?.ready ? "ok" : "warn"} />{p?.phase}{p?.ready ? " · Ready" : ""}</span></KV>
              <KV k="Restarts"><span className="tabnums font-semibold">{p?.restarts ?? 0}</span></KV>
              <KV k="Age">{ago(p?.ageSec ?? 0)}</KV>
              <KV k="Node"><span className="font-mono text-[12px]">{p?.node}</span></KV>
              <KV k="Pod IP"><span className="font-mono text-[12px]">{p?.ip}</span></KV>
              <KV k="Image"><span className="font-mono text-[11.5px] break-all">{p?.image}</span></KV>
            </div>
          </div>

          <div>
            <SecTitle icon={<Cpu size={14} />}>Live metrics</SecTitle>
            {!met ? <p className="text-[12px] text-muted-foreground">No scrape sample yet (or :9153 not reachable).</p> : (
              <Grid cols={3}>
                <Stat label="Requests (total)" value={fmtInt(met.requestsTotal ?? 0)} />
                <Stat label="Cache hit" value={hitRatio === null ? "—" : fmtNum(hitRatio, 1) + "%"} sub={`${fmtInt(met.cacheHits ?? 0)} hits`} />
                <Stat label="Memory" value={fmtBytes(met.memBytes ?? 0)} />
                <Stat label="Goroutines" value={fmtInt(met.goroutines ?? 0)} />
                <Stat label="CPU (s)" value={fmtNum(met.cpuSeconds ?? 0, 1)} />
                <Stat label="Panics" value={fmtInt(met.panics ?? 0)} />
              </Grid>
            )}
          </div>

          <div>
            <SecTitle icon={<MemoryStick size={14} />}>Scrape health</SecTitle>
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-[13px]">
              <KV k="Status">{scrape?.err ? <Pill tone="err">error</Pill> : <Pill tone="ok">up</Pill>}</KV>
              <KV k="Scrape time">{fmtNum(scrape?.scrapeMs ?? 0, 1)} ms</KV>
              <KV k="Samples">{fmtInt(scrape?.samples ?? 0)}</KV>
              <KV k="Last scrape">{det.scrapeTS ? ago((Date.now() - det.scrapeTS) / 1000) + " ago" : "—"}</KV>
            </div>
            {scrape?.err && <pre className="mt-2 overflow-auto rounded-md border border-destructive/40 bg-destructive/5 p-2.5 font-mono text-[11.5px] text-destructive">{scrape.err}</pre>}
          </div>

          <div>
            <SecTitle icon={<Boxes size={14} />}>Recent logs (tail 150)</SecTitle>
            <pre className="max-h-[280px] overflow-auto rounded-md border bg-muted/30 p-3 font-mono text-[11.5px] leading-relaxed">{det.logs || "—"}</pre>
          </div>
        </div>
      )}
    </Drawer>
  );
}

function SecTitle({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><span className="text-muted-foreground">{icon}</span>{children}</div>;
}
function KV({ k, children }: { k: string; children: React.ReactNode }) {
  return <div className="flex items-center justify-between gap-3"><span className="text-muted-foreground">{k}</span><span className="text-right">{children}</span></div>;
}
