import { Activity } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { useSettings } from "@/lib/store";
import { Metrics, Timeseries } from "@/lib/types";
import { Panel } from "@/components/ui/Card";
import { TimeArea } from "@/components/charts/TimeArea";
import { Donut } from "@/components/charts/Donut";
import { BarList } from "@/components/charts/BarList";
import { Histogram } from "@/components/charts/Histogram";
import { Grid, RangeSeg } from "./_shared";
import { CHART, rcodeColor } from "@/lib/colors";
import { fmtNum } from "@/lib/format";

const toItems = (o?: Record<string, number>) => Object.entries(o ?? {}).map(([k, v]) => ({ label: k || "(none)", value: v }));

export function Traffic() {
  const range = useSettings((s) => s.range);
  const { data: ts } = usePoll<Timeseries>(`/api/timeseries?range=${range}`);
  const { data: m } = usePoll<Metrics>("/api/metrics");
  const S = ts?.series ?? {};

  const rcodes = Object.entries(m?.responsesByRcode ?? {}).filter(([, v]) => v > 0).map(([k, v]) => ({ name: k || "OTHER", value: v, color: rcodeColor(k) }));
  const proto = toItems(m?.requestsByProto).map((i, idx) => ({ name: i.label.toUpperCase(), value: i.value, color: idx ? CHART[5] : CHART[0] }));

  return (
    <div className="flex flex-col gap-4">
      <Panel title="Queries per second by response code" icon={<Activity size={15} />} right={<RangeSeg />}>
        <TimeArea ts={ts?.ts ?? []} height={280} stacked yFmt={(v) => fmtNum(v, 0)} series={[
          { key: "noerr", label: "NOERROR", color: rcodeColor("NOERROR"), values: S.noerrorQps ?? [] },
          { key: "nx", label: "NXDOMAIN", color: rcodeColor("NXDOMAIN"), values: S.nxdomainQps ?? [] },
          { key: "sf", label: "SERVFAIL", color: rcodeColor("SERVFAIL"), values: S.servfailQps ?? [] },
        ]} />
      </Panel>

      <Grid cols={2}>
        <Panel title="Query types" subtitle="Requests by DNS record type">
          <BarList items={toItems(m?.requestsByType)} colorFor={(_, i) => CHART[i % CHART.length]} />
        </Panel>
        <Panel title="Top zones" subtitle="Requests by zone served">
          <BarList items={toItems(m?.requestsByZone)} colorFor={(_, i) => CHART[(i + 2) % CHART.length]} />
        </Panel>
      </Grid>

      <Grid cols={3}>
        <Panel title="Response codes">
          <Donut data={rcodes} centerLabel="responses" />
        </Panel>
        <Panel title="Protocol" subtitle="UDP vs TCP">
          <Donut data={proto} centerLabel="queries" />
        </Panel>
        <Panel title="Latency distribution" subtitle="Request duration histogram">
          <Histogram buckets={m?.histogram?.buckets ?? []} height={200} />
        </Panel>
      </Grid>
    </div>
  );
}
