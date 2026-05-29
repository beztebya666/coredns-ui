import { Activity, Database, Timer, ShieldAlert } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { useSettings } from "@/lib/store";
import { Overview as TOverview, Timeseries, Metrics } from "@/lib/types";
import { KpiCard } from "@/components/KpiCard";
import { Panel } from "@/components/ui/Card";
import { Sparkline } from "@/components/charts/Sparkline";
import { TimeArea } from "@/components/charts/TimeArea";
import { Donut } from "@/components/charts/Donut";
import { Stat, Grid, RangeSeg } from "./_shared";
import { CHART, rcodeColor } from "@/lib/colors";
import { fmtNum, fmtInt, pct, fmtMs, ago } from "@/lib/format";

export function Overview() {
  const range = useSettings((s) => s.range);
  const { data: ov } = usePoll<TOverview>("/api/overview");
  const { data: ts } = usePoll<Timeseries>(`/api/timeseries?range=${range}`);
  const { data: m } = usePoll<Metrics>("/api/metrics");
  const S = ts?.series ?? {};
  const r = ov?.rates ?? {};
  const lat = ov?.latency ?? {};
  const cd = ov?.coredns;
  const cl = ov?.cluster;

  const rcodes = Object.entries(m?.responsesByRcode ?? {})
    .filter(([, v]) => v > 0)
    .map(([k, v]) => ({ name: k || "OTHER", value: v, color: rcodeColor(k) }));

  return (
    <div className="flex flex-col gap-4">
      <Grid cols={4}>
        <KpiCard label="Queries / sec" tone="blue" icon={<Activity size={18} />} value={fmtNum(r.qps ?? 0)}
          spark={<Sparkline values={S.qps ?? []} color={CHART[0]} />} />
        <KpiCard label="Cache hit ratio" tone="green" icon={<Database size={18} />} value={pct(r.cacheHitRatio ?? ov?.cache?.hitRatioLifetime ?? 0)}
          spark={<Sparkline values={S.cacheHitPct ?? []} color={CHART[1]} />} />
        <KpiCard label="p99 latency" tone="amber" icon={<Timer size={18} />} value={fmtMs(lat.p99ms)}
          spark={<Sparkline values={S.avgLatencyMs ?? []} color={CHART[2]} />} />
        <KpiCard label="SERVFAIL / sec" tone="red" icon={<ShieldAlert size={18} />} value={fmtNum(r.servfailQps ?? 0)}
          spark={<Sparkline values={S.servfailQps ?? []} color={CHART[3]} />} />
      </Grid>

      <Grid cols={4}>
        <Stat label="CoreDNS pods ready" value={`${cd?.healthyPods ?? 0} / ${cd?.desiredReplicas ?? 0}`} />
        <Stat label="Total queries" value={fmtInt(ov?.totals?.requests)} />
        <Stat label="NXDOMAIN / sec" value={fmtNum(r.nxdomainQps ?? 0)} />
        <Stat label="Forward / sec" value={fmtNum(r.forwardQps ?? 0)} />
      </Grid>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel className="xl:col-span-2" title="Query rate" subtitle="Queries served vs forwarded upstream" icon={<Activity size={15} />} right={<RangeSeg />}>
          <TimeArea ts={ts?.ts ?? []} height={240} yFmt={(v) => fmtNum(v, 0)} series={[
            { key: "qps", label: "queries/s", color: CHART[0], values: S.qps ?? [] },
            { key: "fwd", label: "forward/s", color: CHART[5], values: S.forwardQps ?? [] },
          ]} />
        </Panel>
        <Panel title="Response codes" subtitle="Share of answer codes (lifetime)">
          <Donut data={rcodes} centerLabel="responses" />
        </Panel>
      </div>

      <Grid cols={2}>
        <Panel title="Cache hit ratio" subtitle="% of queries served from cache" icon={<Database size={15} />}>
          <TimeArea ts={ts?.ts ?? []} height={200} yFmt={(v) => fmtNum(v, 0) + "%"} series={[{ key: "hit", label: "cache hit %", color: CHART[1], values: S.cacheHitPct ?? [] }]} />
        </Panel>
        <Panel title="Average latency" subtitle="Mean response time per interval" icon={<Timer size={15} />}>
          <TimeArea ts={ts?.ts ?? []} height={200} yFmt={(v) => fmtNum(v, 2) + "ms"} series={[{ key: "lat", label: "avg latency", color: CHART[2], values: S.avgLatencyMs ?? [] }]} />
        </Panel>
      </Grid>

      <Panel>
        <div className="flex flex-wrap gap-x-8 gap-y-4">
          {[
            ["CoreDNS version", cd?.version || "—"],
            ["Replicas ready", `${cd?.readyReplicas ?? 0} / ${cd?.desiredReplicas ?? 0}`],
            ["Restarts", String(cd?.restarts ?? 0)],
            ["Cluster services", fmtInt(cl?.services)],
            ["Endpoints", fmtInt(cl?.endpoints)],
            ["Collector uptime", ago(ov?.collectorUptimeSec)],
            ["Scrape interval", `${ov?.scrapeIntervalSec ?? "—"}s`],
          ].map(([k, v]) => (
            <div key={k}>
              <div className="text-[11.5px] text-muted-foreground">{k}</div>
              <div className="mt-0.5 text-[15px] font-semibold">{v}</div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
