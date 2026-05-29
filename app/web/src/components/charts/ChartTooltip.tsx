import { fmtClock } from "@/lib/format";

export function ChartTooltip({ active, payload, label, valueFmt, timeLabel }: any) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-[0_24px_50px_-20px_rgb(0_0_0/0.7)]">
      {timeLabel !== false && (
        <div className="mb-1.5 font-medium text-muted-foreground">
          {typeof label === "number" ? fmtClock(label) : label}
        </div>
      )}
      <div className="flex flex-col gap-1">
        {payload.map((p: any, i: number) => (
          <div key={i} className="flex items-center gap-2">
            <span className="size-2.5 rounded-sm" style={{ background: p.color || p.fill }} />
            <span className="text-muted-foreground">{p.name}</span>
            <b className="ml-auto tabnums">{valueFmt ? valueFmt(p.value) : p.value}</b>
          </div>
        ))}
      </div>
    </div>
  );
}
