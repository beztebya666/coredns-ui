import { ReactNode } from "react";
import { Card } from "./ui/Card";
import { cn } from "@/lib/cn";

type Tone = "blue" | "green" | "amber" | "red" | "purple" | "cyan";
const toneClass: Record<Tone, string> = {
  blue: "bg-chart-1/15 text-chart-1",
  green: "bg-chart-2/15 text-chart-2",
  amber: "bg-chart-3/15 text-chart-3",
  red: "bg-chart-4/15 text-chart-4",
  purple: "bg-chart-5/15 text-chart-5",
  cyan: "bg-chart-6/15 text-chart-6",
};

export function KpiCard({
  label,
  value,
  icon,
  tone = "blue",
  foot,
  spark,
}: {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  tone?: Tone;
  foot?: ReactNode;
  spark?: ReactNode;
}) {
  return (
    <Card className="group flex flex-col p-5 transition-all hover:-translate-y-0.5 hover:border-border hover:shadow-[0_1px_2px_rgb(0_0_0/0.4),0_28px_56px_-24px_rgb(0_0_0/0.7)]">
      <div className="flex items-center gap-3">
        <span className={cn("grid size-9 flex-none place-items-center rounded-xl", toneClass[tone])}>{icon}</span>
        <span className="text-[12.5px] font-semibold text-muted-foreground">{label}</span>
      </div>
      <div className="mt-3.5 text-[32px] font-bold leading-none tracking-tight tabnums">{value}</div>
      {spark && <div className="mt-3 h-10">{spark}</div>}
      {foot && <div className="mt-2 flex items-center justify-between gap-2 text-xs">{foot}</div>}
    </Card>
  );
}
