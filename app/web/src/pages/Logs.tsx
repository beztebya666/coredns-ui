import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollText, RefreshCw } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { useSettings } from "@/lib/store";
import { PodInfo } from "@/lib/types";
import { Panel } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

function lineClass(l: string) {
  if (/\[ERROR\]|error|SERVFAIL|panic/i.test(l)) return "text-destructive";
  if (/\[WARNING\]|\[WARN\]/i.test(l)) return "text-warning";
  if (/\[INFO\]/i.test(l)) return "text-muted-foreground";
  return "";
}

export function Logs() {
  const refreshMs = useSettings((s) => s.refreshMs);
  const { data: pods } = usePoll<PodInfo[]>("/api/pods", { interval: 15000 });
  const [pod, setPod] = useState("");
  const [tail, setTail] = useState("200");
  const [auto, setAuto] = useState(true);
  const preRef = useRef<HTMLPreElement>(null);

  useEffect(() => { if (!pod && pods?.length) setPod(pods[0].name); }, [pods, pod]);

  const path = pod ? `/api/pods/logs?pod=${encodeURIComponent(pod)}&tail=${tail}` : "";
  const { data, refetch, isFetching } = usePoll<{ logs: string }>(path, { enabled: !!pod, interval: auto ? Math.max(refreshMs, 3000) : 0 });

  useEffect(() => { if (preRef.current) preRef.current.scrollTop = preRef.current.scrollHeight; }, [data]);

  const lines = useMemo(() => (data?.logs ?? "").split("\n"), [data]);
  const podOpts = (pods ?? []).map((p) => ({ label: p.name, value: p.name }));

  return (
    <div className="flex flex-col gap-4">
      <Panel title="CoreDNS pod logs" icon={<ScrollText size={15} />}
        right={
          <div className="flex items-end gap-3">
            <label className="flex flex-col gap-1 text-[11px] font-semibold text-muted-foreground">Pod<Select value={pod} onChange={setPod} options={podOpts.length ? podOpts : [{ label: "(none)", value: "__none__" }]} className="w-56" /></label>
            <label className="flex flex-col gap-1 text-[11px] font-semibold text-muted-foreground">Tail<Select value={tail} onChange={setTail} options={["100", "200", "500", "1000"].map((v) => ({ label: v, value: v }))} className="w-24" /></label>
            <label className="flex flex-col items-center gap-1 text-[11px] font-semibold text-muted-foreground">Auto<Switch checked={auto} onChange={setAuto} /></label>
            <Button size="md" onClick={() => refetch()}><RefreshCw size={15} className={cn(isFetching && "animate-spin")} /> Fetch</Button>
          </div>
        }
      >
        <pre ref={preRef} className="max-h-[620px] overflow-auto rounded-lg border bg-card p-3.5 font-mono text-[12px] leading-relaxed">
          {lines.map((l, i) => (
            <div key={i} className={lineClass(l)}>{l || " "}</div>
          ))}
        </pre>
      </Panel>
    </div>
  );
}
