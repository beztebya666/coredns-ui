import { Server, Globe } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { ClusterInfo } from "@/lib/types";
import { Panel } from "@/components/ui/Card";
import { Stat, BigStat, Grid } from "./_shared";
import { fmtInt } from "@/lib/format";

export function Cluster() {
  const { data: c } = usePoll<ClusterInfo>("/api/cluster", { interval: 10000 });
  return (
    <div className="flex flex-col gap-4">
      <Grid cols={4}>
        <Stat label="Kubernetes" value={c?.k8sVersion || "—"} />
        <Stat label="Nodes ready" value={`${c?.nodesReady ?? 0} / ${c?.nodes ?? 0}`} />
        <Stat label="Namespaces" value={fmtInt(c?.namespaces)} />
        <Stat label="Pods running" value={`${fmtInt(c?.podsRunning)} / ${fmtInt(c?.pods)}`} />
      </Grid>
      <Grid cols={2}>
        <BigStat label="Services" value={fmtInt(c?.services)} hint="Every Service is a DNS name CoreDNS must resolve" />
        <BigStat label="Endpoints" value={fmtInt(c?.endpoints)} hint="Backends behind Services — the real DNS fan-out" />
      </Grid>
      <Panel title="Why this matters for CoreDNS" icon={<Globe size={15} />}>
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          In a large cluster, every Service and Pod is an A/AAAA/SRV name CoreDNS answers — often thousands of QPS.
          The <span className="font-mono text-foreground">kubernetes</span> plugin watches the API for these objects;
          more Services &amp; Endpoints mean a larger in-memory zone and more cache pressure. Counts here are fetched
          cheaply via the API server's pagination metadata (no full listing), so this scales to 100k+ services.
          Use <b>Traffic</b> and <b>Cache</b> to keep latency low at scale.
        </p>
      </Panel>
    </div>
  );
}
