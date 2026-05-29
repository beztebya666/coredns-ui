import { Network, Server, Boxes, HardDrive, Gauge } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { Panel } from "@/components/ui/Card";
import { Pill, Dot } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/Misc";
import { Grid } from "./_shared";

export function Resolver() {
  const { data } = usePoll<any>("/api/resolver", { interval: 15000 });
  const { data: nl } = usePoll<any>("/api/nodelocal", { interval: 30000 });
  const cd = data?.coredns ?? {};
  const kd = data?.kubeDNS ?? {};
  const pod = data?.pod ?? {};
  const host = data?.host ?? {};

  return (
    <div className="flex flex-col gap-4">
      <Grid cols={2}>
        <Panel title="CoreDNS (cluster resolver)" icon={<Network size={15} />}>
          <div className="flex flex-col gap-3 text-[13px]">
            <KV k="Cluster domain"><span className="font-mono">{cd.clusterDomain || "—"}</span></KV>
            <KV k="Cache TTL"><span className="font-mono">{cd.cacheTTL || "—"}</span></KV>
            <div>
              <div className="mb-1 text-[11.5px] text-muted-foreground">Upstreams (forward)</div>
              <div className="flex flex-wrap gap-1.5">
                {(cd.upstreams ?? []).length ? cd.upstreams.map((u: string) => <Pill key={u} tone="info">{u}</Pill>) : <span className="text-muted-foreground">—</span>}
              </div>
            </div>
          </div>
        </Panel>
        <Panel title="kube-dns service" icon={<Server size={15} />}>
          <div className="flex flex-col gap-3 text-[13px]">
            <KV k="ClusterIP"><span className="font-mono text-base font-semibold">{kd.clusterIP || "—"}</span></KV>
            <KV k="Service"><span className="font-mono">{kd.service}</span></KV>
            <p className="text-xs text-muted-foreground">This is the in-cluster DNS IP every pod points at.</p>
          </div>
        </Panel>
      </Grid>

      <Grid cols={2}>
        <Panel title="Pod resolver (kubelet-injected)" icon={<Boxes size={15} />}>
          <div className="flex flex-col gap-3 text-[13px]">
            <KV k="nameserver"><span className="font-mono">{(pod.nameservers ?? []).join(", ") || "—"}</span></KV>
            <KV k="ndots"><span className="font-mono">{pod.ndots ?? "—"}</span></KV>
            <div>
              <div className="mb-1 text-[11.5px] text-muted-foreground">search domains</div>
              <div className="flex flex-wrap gap-1.5">{(pod.searchExample ?? []).map((s: string) => <Pill key={s}>{s}</Pill>)}</div>
            </div>
            <p className="text-xs text-muted-foreground">{pod.note}</p>
          </div>
        </Panel>
        <Panel title="Linux host resolver" subtitle="/etc/resolv.conf on the node (read-only mount)" icon={<HardDrive size={15} />}>
          {!host.available ? (
            <EmptyState title="Host resolv.conf not mounted" hint={`Expected at ${host.path ?? "/host/etc/resolv.conf"}.`} />
          ) : (
            <div className="flex flex-col gap-3 text-[13px]">
              <KV k="nameservers"><span className="font-mono">{(host.nameservers ?? []).join(", ") || "—"}</span></KV>
              {(host.search ?? []).length > 0 && <KV k="search"><span className="font-mono">{host.search.join(" ")}</span></KV>}
              <details>
                <summary className="cursor-pointer text-xs text-muted-foreground">raw /etc/resolv.conf</summary>
                <pre className="mt-2 overflow-auto rounded-md border bg-muted/30 p-3 font-mono text-[12px]">{host.raw}</pre>
              </details>
            </div>
          )}
        </Panel>
      </Grid>

      <Panel
        title="NodeLocal DNSCache"
        subtitle="Per-node DNS cache daemon that intercepts pod lookups before kube-dns (cuts conntrack load & tail latency)"
        icon={<Gauge size={15} />}
        right={nl && <Pill tone={nl.present ? (nl.ready >= nl.desired && nl.desired > 0 ? "ok" : "warn") : "default"}>{nl.present ? "installed" : "not installed"}</Pill>}
      >
        {!nl ? (
          <div className="py-6 text-center text-sm text-muted-foreground">checking…</div>
        ) : !nl.present ? (
          <EmptyState
            title="NodeLocal DNSCache is not installed"
            hint="No node-local-dns DaemonSet found in kube-system. If you run it, this UI will show per-node coverage, image and rollout here."
          />
        ) : (
          <div className="flex flex-col gap-3 text-[13px]">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <KV k="DaemonSet"><span className="font-mono">{nl.name}</span></KV>
              <KV k="Coverage"><span className="font-mono font-semibold">{nl.ready}/{nl.desired}</span> <span className="text-muted-foreground">ready · {nl.nodes} nodes</span></KV>
              <KV k="Image"><span className="font-mono text-[12px] break-all">{nl.image || "—"}</span></KV>
            </div>
            <div>
              <div className="mb-1 text-[11.5px] text-muted-foreground">Pods per node</div>
              <div className="flex flex-wrap gap-1.5">
                {(nl.pods ?? []).length ? nl.pods.map((p: any) => (
                  <span key={p.name} className="inline-flex items-center gap-1.5 rounded-md border bg-muted/30 px-2 py-1 font-mono text-[11.5px]">
                    <Dot tone={p.ready ? "ok" : "err"} /> {p.node || "?"}
                  </span>
                )) : <span className="text-muted-foreground">—</span>}
              </div>
            </div>
          </div>
        )}
      </Panel>

      <Panel title="Live Corefile" subtitle="The running CoreDNS configuration">
        <pre className="max-h-[420px] overflow-auto rounded-md border bg-muted/30 p-3.5 font-mono text-[12px] leading-relaxed">{cd.corefile || "—"}</pre>
      </Panel>
    </div>
  );
}

function KV({ k, children }: { k: string; children: React.ReactNode }) {
  return <div className="flex items-center justify-between gap-3"><span className="text-muted-foreground">{k}</span>{children}</div>;
}
