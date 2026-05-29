import { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Sector } from "recharts";
import { fmtNum } from "@/lib/format";
import { cn } from "@/lib/cn";

export interface Slice { name: string; value: number; color: string; }

function ActiveSlice(props: any) {
  const { cx, cy, innerRadius, outerRadius, startAngle, endAngle, fill } = props;
  return (
    <g>
      <Sector cx={cx} cy={cy} innerRadius={innerRadius} outerRadius={outerRadius + 6} startAngle={startAngle} endAngle={endAngle} fill={fill} />
      <Sector cx={cx} cy={cy} innerRadius={outerRadius + 8} outerRadius={outerRadius + 10} startAngle={startAngle} endAngle={endAngle} fill={fill} opacity={0.4} />
    </g>
  );
}

export function Donut({
  data,
  height = 200,
  centerLabel,
  centerValue,
  valueFmt = (v: number) => fmtNum(v, 0),
  legend = true,
}: {
  data: Slice[];
  height?: number;
  centerLabel?: string;
  centerValue?: string;
  valueFmt?: (v: number) => string;
  legend?: boolean;
}) {
  const items = (data || []).filter((d) => d.value > 0);
  const total = items.reduce((a, b) => a + b.value, 0);
  const [active, setActive] = useState(-1);

  return (
    <div>
      <div className="relative" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart margin={{ top: 6, right: 6, bottom: 6, left: 6 }}>
            <Pie
              data={items}
              dataKey="value"
              nameKey="name"
              innerRadius="62%"
              outerRadius="88%"
              paddingAngle={1.5}
              stroke="none"
              isAnimationActive={false}
              activeIndex={active >= 0 ? active : undefined}
              activeShape={ActiveSlice}
              onMouseEnter={(_, i) => setActive(i)}
              onMouseLeave={() => setActive(-1)}
            >
              {items.map((d, i) => (
                <Cell key={i} fill={d.color} opacity={active === -1 || active === i ? 1 : 0.4} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          {active >= 0 && items[active] ? (
            <>
              <div className="text-xl font-bold tabnums">{valueFmt(items[active].value)}</div>
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="size-2 rounded-sm" style={{ background: items[active].color }} />
                {items[active].name}
              </div>
            </>
          ) : (
            <>
              <div className="text-xl font-bold tabnums">{centerValue ?? fmtNum(total, 0)}</div>
              <div className="text-[11px] text-muted-foreground">{centerLabel ?? "total"}</div>
            </>
          )}
        </div>
      </div>

      {legend && items.length > 0 && (
        <div className="mt-3 flex flex-col gap-1">
          {items.map((d, i) => (
            <div
              key={d.name}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(-1)}
              className={cn(
                "flex cursor-default items-center gap-2 rounded-md px-2 py-1 text-xs transition-colors",
                active === i ? "bg-muted text-foreground" : "text-muted-foreground"
              )}
            >
              <span className="size-2.5 rounded-sm" style={{ background: d.color }} />
              <span className="truncate">{d.name}</span>
              <b className="ml-auto tabnums text-foreground">{valueFmt(d.value)}</b>
              <span className="w-12 text-right tabnums text-muted-foreground/70">{total ? ((d.value / total) * 100).toFixed(1) + "%" : ""}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// kept for backward compatibility
export function Legend({ items }: { items: { name: string; color: string; value?: string }[] }) {
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
      {items.map((it) => (
        <span key={it.name} className="inline-flex items-center gap-2 text-xs text-muted-foreground">
          <span className="size-2.5 rounded-sm" style={{ background: it.color }} />
          {it.name}
          {it.value != null && <b className="text-foreground tabnums">{it.value}</b>}
        </span>
      ))}
    </div>
  );
}
