import { Timer } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { useSettings } from "@/lib/store";
import { Metrics, Timeseries } from "@/lib/types";
import { Panel } from "@/components/ui/Card";
import { TimeArea } from "@/components/charts/TimeArea";
import { Histogram } from "@/components/charts/Histogram";
import { Stat, Grid, RangeSeg } from "./_shared";
import { CHART } from "@/lib/colors";
import { fmtMs, fmtNum } from "@/lib/format";

export function Latency() {
  const range = useSettings((s) => s.range);
  const { data: ts } = usePoll<Timeseries>(`/api/timeseries?range=${range}`);
  const { data: m } = usePoll<Metrics>("/api/metrics");
  const h = m?.histogram;
  return (
    <div className="flex flex-col gap-4">
      <Grid cols={3}>
        <Stat label="p50 (median)" value={fmtMs((h?.p50 ?? 0) * 1000)} />
        <Stat label="p90" value={fmtMs((h?.p90 ?? 0) * 1000)} />
        <Stat label="p99" value={fmtMs((h?.p99 ?? 0) * 1000)} />
      </Grid>
      <Grid cols={2}>
        <Panel title="Request duration histogram" subtitle="Distribution of response times across all queries" icon={<Timer size={15} />}>
          <Histogram buckets={h?.buckets ?? []} height={280} />
        </Panel>
        <Panel title="Average latency over time" right={<RangeSeg />}>
          <TimeArea ts={ts?.ts ?? []} height={280} yFmt={(v) => fmtNum(v, 2) + "ms"} series={[{ key: "lat", label: "avg latency", color: CHART[2], values: ts?.series?.avgLatencyMs ?? [] }]} />
        </Panel>
      </Grid>
    </div>
  );
}
