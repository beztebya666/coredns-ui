import { Database } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { useSettings } from "@/lib/store";
import { Metrics, Overview, Timeseries } from "@/lib/types";
import { Panel } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { TimeArea } from "@/components/charts/TimeArea";
import { Donut } from "@/components/charts/Donut";
import { Stat, Grid, RangeSeg } from "./_shared";
import { CHART } from "@/lib/colors";
import { fmtInt, fmtNum, pct } from "@/lib/format";

export function Cache() {
  const range = useSettings((s) => s.range);
  const { data: ts } = usePoll<Timeseries>(`/api/timeseries?range=${range}`);
  const { data: m } = usePoll<Metrics>("/api/metrics");
  const { data: ov } = usePoll<Overview>("/api/overview");
  const S = ts?.series ?? {};
  const c = m?.cache;
  const donut = [
    { name: "Hits", value: c?.hits ?? 0, color: CHART[1] },
    { name: "Misses", value: c?.misses ?? 0, color: CHART[3] },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Grid cols={4}>
        <Stat label="Hit ratio (lifetime)" value={pct(ov?.cache?.hitRatioLifetime ?? 0)} />
        <Stat label="Cache entries" value={fmtInt(c?.entries)} />
        <Stat label="Cache hits" value={fmtInt(c?.hits)} />
        <Stat label="Cache misses" value={fmtInt(c?.misses)} />
      </Grid>
      <Grid cols={2}>
        <Panel title="Cache hit ratio over time" icon={<Database size={15} />} right={<RangeSeg />}>
          <TimeArea ts={ts?.ts ?? []} height={240} yFmt={(v) => fmtNum(v, 0) + "%"} series={[{ key: "hit", label: "hit %", color: CHART[1], values: S.cacheHitPct ?? [] }]} />
        </Panel>
        <Panel title="Cache entries over time">
          <TimeArea ts={ts?.ts ?? []} height={240} yFmt={(v) => fmtNum(v, 0)} series={[{ key: "ent", label: "entries", color: CHART[4], values: S.cacheEntries ?? [] }]} />
        </Panel>
      </Grid>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title="Hits vs misses">
          <Donut data={donut} centerLabel="lookups" />
        </Panel>
        <Panel className="xl:col-span-2" title="How CoreDNS caching works">
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            CoreDNS caches positive and negative answers, bounded by each record's TTL. A high hit ratio means
            most lookups never reach upstream resolvers — lower latency and far less load at scale. The{" "}
            <span className="font-mono text-foreground">cache</span> plugin governs this; tune its TTL and pool
            sizes in the Corefile.
          </p>
          <div className="mt-4 flex gap-2">
            <Pill tone="info">cache plugin</Pill>
            <Pill>denial + success pools</Pill>
            <Pill tone="purple">TTL-bounded</Pill>
          </div>
        </Panel>
      </div>
    </div>
  );
}
