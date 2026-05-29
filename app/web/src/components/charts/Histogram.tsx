import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartTheme } from "./theme";
import { ChartTooltip } from "./ChartTooltip";
import { Bucket } from "@/lib/types";

function leLabel(le: number): string {
  if (le >= 1) return le + "s";
  if (le >= 0.001) return (le * 1000).toFixed(le * 1000 < 10 ? 1 : 0) + "ms";
  return (le * 1e6).toFixed(0) + "µs";
}

export function Histogram({ buckets, height = 240 }: { buckets: Bucket[]; height?: number }) {
  const t = useChartTheme();
  const finite = (buckets || []).filter((b) => b.le < 1e300);
  const data: any[] = [];
  let prev = 0;
  for (const b of finite) {
    data.push({ bucket: "≤" + leLabel(b.le), count: Math.max(0, b.count - prev) });
    prev = b.count;
  }
  if (data.length < 2) return <div className="flex items-center justify-center text-sm text-muted-foreground" style={{ height }}>no data</div>;
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
          <CartesianGrid stroke={t.grid} vertical={false} />
          <XAxis dataKey="bucket" tick={{ fill: t.axis, fontSize: 10 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={20} />
          <YAxis tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
          <Tooltip content={<ChartTooltip timeLabel={true} />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
          <Bar dataKey="count" name="queries" fill="#5b8cff" radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
