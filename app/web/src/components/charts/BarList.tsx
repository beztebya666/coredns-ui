import { fmtNum } from "@/lib/format";
import { cn } from "@/lib/cn";

export interface BarItem { label: string; value: number; color?: string; }

export function BarList({
  items,
  top = 10,
  valueFmt = (v: number) => fmtNum(v, 0),
  colorFor,
  className,
}: {
  items: BarItem[];
  top?: number;
  valueFmt?: (v: number) => string;
  colorFor?: (label: string, i: number) => string;
  className?: string;
}) {
  const sorted = [...(items || [])].sort((a, b) => b.value - a.value).slice(0, top);
  const max = Math.max(1, ...sorted.map((i) => i.value));
  if (!sorted.length) return <div className="py-10 text-center text-sm text-muted-foreground">no data</div>;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {sorted.map((it, i) => (
        <div key={it.label + i} className="relative flex h-8 items-center overflow-hidden rounded-md">
          <div
            className="absolute inset-y-0 left-0 rounded-md opacity-90 transition-all"
            style={{ width: `${Math.max(2, (it.value / max) * 100)}%`, background: (it.color || colorFor?.(it.label, i) || "#5b8cff") + "33", borderLeft: `2px solid ${it.color || colorFor?.(it.label, i) || "#5b8cff"}` }}
          />
          <span title={it.label} className="relative z-[1] truncate pl-2.5 text-[12.5px] font-medium">{it.label}</span>
          <span className="relative z-[1] ml-auto pr-2.5 text-[12.5px] font-semibold tabnums text-muted-foreground">{valueFmt(it.value)}</span>
        </div>
      ))}
    </div>
  );
}
