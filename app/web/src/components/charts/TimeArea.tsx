import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartTheme } from "./theme";
import { ChartTooltip } from "./ChartTooltip";
import { fmtClock, fmtNum } from "@/lib/format";

export interface Series {
  key: string;
  label: string;
  color: string;
  values: number[];
}

export function TimeArea({
  ts,
  series,
  height = 240,
  stacked = false,
  yFmt = (v: number) => fmtNum(v, 0),
}: {
  ts: number[];
  series: Series[];
  height?: number;
  stacked?: boolean;
  yFmt?: (v: number) => string;
}) {
  const t = useChartTheme();
  const data = (ts || []).map((time, i) => {
    const row: any = { t: time };
    series.forEach((s) => (row[s.key] = s.values?.[i] ?? 0));
    return row;
  });

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
          <defs>
            {series.map((s) => (
              <linearGradient key={s.key} id={`g-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={stacked ? 0.55 : 0.28} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid stroke={t.grid} vertical={false} />
          <XAxis
            dataKey="t"
            tickFormatter={(v) => fmtClock(v)}
            tick={{ fill: t.axis, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            minTickGap={48}
          />
          <YAxis tickFormatter={yFmt} tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
          <Tooltip content={<ChartTooltip valueFmt={yFmt} />} />
          {series.map((s) => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.label}
              stackId={stacked ? "1" : undefined}
              stroke={s.color}
              strokeWidth={2}
              fill={`url(#g-${s.key})`}
              isAnimationActive={false}
              dot={false}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
