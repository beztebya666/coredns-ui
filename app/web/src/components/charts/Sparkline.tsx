import { Area, AreaChart, ResponsiveContainer } from "recharts";

export function Sparkline({ values, color = "#5b8cff" }: { values: number[]; color?: string }) {
  const data = (values || []).map((v, i) => ({ i, v }));
  if (data.length < 2) return <div className="h-full" />;
  const id = "sp-" + Math.abs(color.split("").reduce((a, c) => a + c.charCodeAt(0), 0));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.35} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <Area type="monotone" dataKey="v" stroke={color} strokeWidth={1.8} fill={`url(#${id})`} isAnimationActive={false} dot={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
