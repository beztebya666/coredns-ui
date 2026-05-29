import { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "default" | "ok" | "warn" | "err" | "info" | "purple";
const tones: Record<Tone, string> = {
  default: "bg-muted text-muted-foreground",
  ok: "bg-success/15 text-success",
  warn: "bg-warning/15 text-warning",
  err: "bg-destructive/15 text-destructive",
  info: "bg-primary/15 text-primary",
  purple: "bg-chart-5/15 text-chart-5",
};

export function Pill({ tone = "default", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}

export function Dot({ tone = "default", pulse }: { tone?: "ok" | "err" | "default"; pulse?: boolean }) {
  const c = tone === "ok" ? "bg-success" : tone === "err" ? "bg-destructive" : "bg-muted-foreground";
  const ring = tone === "ok" ? "ring-success/20" : tone === "err" ? "ring-destructive/20" : "ring-transparent";
  return <span className={cn("size-2 rounded-full ring-4", c, ring, pulse && "animate-pulse2")} />;
}
