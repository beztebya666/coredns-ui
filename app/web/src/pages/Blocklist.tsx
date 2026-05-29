import { useEffect, useState } from "react";
import { Ban, Save, ShieldCheck } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { postJSON } from "@/lib/api";
import { Panel } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { Grid } from "./_shared";
import { toast } from "@/lib/toast";

export function Blocklist() {
  const { data, refetch } = usePoll<any>("/api/blocklist", { interval: 0 });
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (text === null && data) setText((data.domains || []).join("\n"));
  }, [data, text]);

  const domains = (text || "").split("\n").map((s) => s.trim()).filter(Boolean);

  async function save() {
    setBusy(true);
    try {
      const r = await postJSON("/api/blocklist", { domains });
      toast.ok(r.count > 0 ? `Blocked ${r.count} domain(s) — CoreDNS reloading` : "Blocklist cleared — CoreDNS reloading", "Blocklist");
      setTimeout(refetch, 1500);
    } catch (e: any) { toast.err(e.message); } finally { setBusy(false); }
  }

  return (
    <Grid cols={2}>
      <Panel
        title="Blocklist (sinkhole)"
        subtitle="Answer NXDOMAIN for these domains and all their subdomains"
        icon={<Ban size={15} />}
        right={data?.enabled ? <Pill tone="err">{data.count} blocked</Pill> : <Pill tone="ok">none active</Pill>}
      >
        <textarea
          value={text ?? ""}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          placeholder={"ads.example.com\ntracker.net\nmalware.test"}
          className="min-h-[320px] w-full rounded-lg border bg-muted/30 p-3.5 font-mono text-[13px] leading-relaxed outline-none focus:border-primary focus:ring-2 focus:ring-ring/40"
        />
        <div className="mt-3 flex items-center justify-between">
          <span className="text-[12px] text-muted-foreground">{domains.length} domain(s) · one per line</span>
          <Button variant="primary" onClick={save} disabled={busy}>{busy ? "Applying…" : <><Save size={14} /> Apply blocklist</>}</Button>
        </div>
      </Panel>

      <Panel title="How it works" icon={<ShieldCheck size={15} />}>
        <div className="flex flex-col gap-3 text-[13px] leading-relaxed text-muted-foreground">
          <p>
            coredns-ui injects a single managed <span className="font-mono text-foreground">template</span> block into the
            Corefile that returns <span className="font-mono text-foreground">NXDOMAIN</span> for any query matching a
            blocked domain (and its subdomains). CoreDNS 1.8.6 ships the <span className="font-mono text-foreground">template</span> plugin,
            so no upgrade is needed.
          </p>
          <p>
            Every change is backed up first — revert anytime from <span className="text-foreground">Corefile → revision history</span>.
            The managed region is delimited by <span className="font-mono">{`# coredns-ui-blocklist`}</span> markers, so your other
            Corefile edits are untouched.
          </p>
          <div className="rounded-lg border bg-muted/30 p-3 font-mono text-[12px]">
            template ANY ANY {"{"}<br />
            &nbsp;&nbsp;match (^|[.])(ads\.example\.com|tracker\.net)[.]$<br />
            &nbsp;&nbsp;rcode NXDOMAIN<br />
            {"}"}
          </div>
          <p className="text-[12px]">Tip: test a blocked name in the <span className="text-foreground">Query Tool</span> — it should return NXDOMAIN.</p>
        </div>
      </Panel>
    </Grid>
  );
}
