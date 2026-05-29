import { ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import { Segmented } from "@/components/ui/Segmented";
import { useSettings } from "@/lib/store";

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <Card className="p-4">
      <div className="text-[11.5px] font-medium text-muted-foreground">{label}</div>
      <div className="mt-1 text-[22px] font-bold tabnums leading-tight">{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-muted-foreground">{sub}</div>}
    </Card>
  );
}

export function BigStat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <Card className="p-5">
      <div className="text-[12.5px] font-medium text-muted-foreground">{label}</div>
      <div className="my-1.5 text-[40px] font-extrabold tabnums leading-none tracking-tight">{value}</div>
      {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
    </Card>
  );
}

const RANGES = [
  { label: "5m", value: "5m" },
  { label: "15m", value: "15m" },
  { label: "30m", value: "30m" },
  { label: "1h", value: "1h" },
];

export function RangeSeg() {
  const { range, setRange } = useSettings();
  return <Segmented options={RANGES} value={range} onChange={setRange} />;
}

export function Grid({ cols, children, className }: { cols: number; children: ReactNode; className?: string }) {
  const map: Record<number, string> = {
    2: "grid-cols-1 md:grid-cols-2",
    3: "grid-cols-1 md:grid-cols-2 xl:grid-cols-3",
    4: "grid-cols-2 xl:grid-cols-4",
  };
  return <div className={`grid gap-4 ${map[cols] ?? ""} ${className ?? ""}`}>{children}</div>;
}
