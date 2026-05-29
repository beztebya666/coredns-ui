import { useEffect, useState } from "react";
import { BellRing, CheckCircle2, AlertTriangle, XCircle, Save } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { postJSON } from "@/lib/api";
import { Panel } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { Grid } from "./_shared";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/cn";

interface Alert { id: string; label: string; status: "ok" | "warn" | "critical"; value: string; threshold: string; detail: string; }

const ICON = { ok: CheckCircle2, warn: AlertTriangle, critical: XCircle };
const TONE = { ok: "text-success", warn: "text-warning", critical: "text-destructive" };
const RING = { ok: "border-border/60", warn: "border-warning/40 bg-warning/5", critical: "border-destructive/40 bg-destructive/5" };

function num(v: any, d = 0) { const n = Number(v); return isNaN(n) ? d : n; }

export function Alerts() {
  const { data } = usePoll<any>("/api/alerts", { interval: 5000 });
  const alerts: Alert[] = data?.alerts ?? [];
  const firing = data?.firing ?? 0;

  const [th, setTh] = useState<any>(null);
  useEffect(() => { if (data?.thresholds && !th) setTh(data.thresholds); }, [data, th]);

  async function save() {
    try {
      await postJSON("/api/alerts/config", {
        p99Ms: num(th.p99Ms, 100),
        servfailQps: num(th.servfailQps, 1),
        nxdomainRatio: num(th.nxdomainRatio, 0.6),
        cacheHitRatioMin: num(th.cacheHitRatioMin, 0.2),
      });
      toast.ok("Thresholds saved", "Alerts");
    } catch (e: any) { toast.err(e.message); }
  }

  const field = (label: string, key: string, step = "1", suffix = "") => (
    <label className="flex items-center justify-between gap-3 text-[13px]">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center gap-2">
        <input type="number" step={step} value={th?.[key] ?? ""} onChange={(e) => setTh({ ...th, [key]: e.target.value })}
          className="h-8 w-24 rounded-md border bg-muted/40 px-2.5 text-right text-[13px] outline-none focus:border-primary focus:ring-2 focus:ring-ring/40" />
        <span className="w-6 text-left text-[12px] text-muted-foreground">{suffix}</span>
      </span>
    </label>
  );

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="Health & alerts"
        subtitle="Rules evaluated continuously against live CoreDNS metrics & tracing"
        icon={<BellRing size={15} />}
        right={firing > 0 ? <Pill tone="err">{firing} firing</Pill> : <Pill tone="ok">all clear</Pill>}
      >
        <Grid cols={2}>
          {alerts.map((a) => {
            const Icon = ICON[a.status];
            return (
              <div key={a.id} className={cn("flex items-start gap-3 rounded-lg border p-3.5", RING[a.status])}>
                <Icon size={18} className={cn("mt-0.5 flex-none", TONE[a.status])} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-semibold">{a.label}</span>
                    <span className={cn("font-semibold tabnums", TONE[a.status])}>{a.value}</span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
                    <span>{a.detail}</span>
                    <span className="whitespace-nowrap">target {a.threshold}</span>
                  </div>
                </div>
              </div>
            );
          })}
          {alerts.length === 0 && <div className="col-span-2 py-8 text-center text-sm text-muted-foreground">Evaluating…</div>}
        </Grid>
      </Panel>

      <Panel title="Alert thresholds" subtitle="Tune the rules — persisted in the coredns-ui config" icon={<AlertTriangle size={15} />} className="max-w-xl">
        {!th ? <div className="text-sm text-muted-foreground">Loading…</div> : (
          <div className="flex flex-col gap-3">
            {field("p99 latency", "p99Ms", "5", "ms")}
            {field("SERVFAIL rate", "servfailQps", "0.5", "/s")}
            {field("Max NXDOMAIN ratio", "nxdomainRatio", "0.05", "")}
            {field("Min cache hit ratio", "cacheHitRatioMin", "0.05", "")}
            <div className="mt-1 flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">ratios are 0–1 (e.g. 0.6 = 60%)</span>
              <Button variant="primary" size="sm" onClick={save}><Save size={14} /> Save thresholds</Button>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
