import { Settings as SettingsIcon, Shield } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { useSettings } from "@/lib/store";
import { Panel } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Segmented } from "@/components/ui/Segmented";
import { Select } from "@/components/ui/Select";
import { Grid } from "./_shared";
import { ago } from "@/lib/format";

export function SettingsPage() {
  const { theme, setTheme, refreshMs, setRefreshMs, range, setRange } = useSettings();
  const { data: h } = usePoll<any>("/api/health", { interval: 5000 });

  return (
    <Grid cols={2}>
      <Panel title="Appearance & refresh" icon={<SettingsIcon size={15} />}>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col items-start gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Theme</span>
            <Segmented value={theme} onChange={(v) => setTheme(v as any)} options={[{ label: "Dark", value: "dark" }, { label: "Light", value: "light" }]} className="w-fit" />
          </div>
          <div className="flex flex-col items-start gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Auto-refresh interval</span>
            <Select value={String(refreshMs)} onChange={(v) => setRefreshMs(Number(v))}
              options={[["5 seconds", "5000"], ["10 seconds", "10000"], ["30 seconds", "30000"], ["1 minute", "60000"], ["Off", "0"]].map(([l, v]) => ({ label: l, value: v }))}
              className="w-56" />
          </div>
          <div className="flex flex-col items-start gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Chart time range</span>
            <Select value={range} onChange={setRange}
              options={[["5 minutes", "5m"], ["15 minutes", "15m"], ["30 minutes", "30m"], ["1 hour", "1h"], ["2 hours", "2h"]].map(([l, v]) => ({ label: l, value: v }))}
              className="w-56" />
          </div>
        </div>
      </Panel>

      <Panel title="About & status" icon={<Shield size={15} />}>
        <div className="flex flex-col gap-2.5">
          {[
            ["API server", h?.ok ? <Pill tone="ok">online</Pill> : <Pill tone="err">offline</Pill>],
            ["Metrics collector", h?.collectorUp ? <Pill tone="ok">running</Pill> : <Pill tone="warn">starting</Pill>],
            ["CoreDNS", h?.coreDnsUp ? <Pill tone="ok">healthy</Pill> : <Pill tone="err">down</Pill>],
            ["Scrape interval", <Pill>{h?.scrapeInterval ?? "—"}s</Pill>],
            ["Backend uptime", <Pill>{ago(h?.uptimeSeconds)}</Pill>],
          ].map(([k, v], i) => (
            <div key={i} className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{k as any}</span>
              {v as any}
            </div>
          ))}
        </div>
        <div className="my-4 border-t" />
        <p className="text-[12.5px] leading-relaxed text-muted-foreground">
          <b className="text-foreground">coredns-ui</b> — a self-contained observability &amp; management console for
          CoreDNS on Kubernetes. Metrics are scraped directly from CoreDNS <span className="font-mono">:9153</span> and
          kept in memory (no external Prometheus required). Corefile edits are versioned in a ConfigMap.
        </p>
      </Panel>
    </Grid>
  );
}
