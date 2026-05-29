import { useEffect, useState } from "react";
import { Save, Check, RefreshCw, RotateCw, Download, FileCode2, History, Stethoscope, GitCompare, Package } from "lucide-react";
import { getJSON, putJSON, postJSON } from "@/lib/api";
import { usePoll } from "@/lib/usePoll";
import { HistoryEntry } from "@/lib/types";
import { Panel } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { toast } from "@/lib/toast";
import { fmtDate } from "@/lib/format";
import { lineDiff, diffStat, DiffOp } from "@/lib/diff";

const SNIPPETS: Record<string, string> = {
  log: "    log",
  errors: "    errors",
  cache: "    cache 30",
  "forward 1.1.1.1": "    forward . 1.1.1.1 8.8.8.8 {\n       max_concurrent 1000\n    }",
  rewrite: "    rewrite name example.com example.default.svc.cluster.local",
  hosts: "    hosts {\n       10.0.0.10 custom.internal\n       fallthrough\n    }",
  "template NXDOMAIN": "    template ANY ANY blocked.example {\n       rcode NXDOMAIN\n    }",
  prometheus: "    prometheus :9153",
};

export function Corefile() {
  const [text, setText] = useState("");
  const [autoReload, setAutoReload] = useState(false);
  const [status, setStatus] = useState("");
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [diff, setDiff] = useState<{ id: string; ops: DiffOp[] } | null>(null);
  const { data: doctor } = usePoll<any>("/api/corefile/doctor", { interval: 30000 });

  async function load() {
    const d = await getJSON("/api/corefile");
    setText(d.corefile || "");
    setAutoReload(!!d.autoReload);
    setStatus("Loaded (resourceVersion " + (d.resourceVersion || "?") + ")");
  }
  async function loadHistory() {
    setHistory(await getJSON<HistoryEntry[]>("/api/corefile/history").catch(() => []));
  }
  useEffect(() => { load(); loadHistory(); }, []);

  async function save() {
    try {
      await putJSON("/api/corefile", { corefile: text, createBackup: true, note: "edited via UI" });
      toast.ok("Corefile saved — CoreDNS will reload", "Saved");
      load(); loadHistory();
    } catch (e: any) { toast.err(e.message, "Save failed"); }
  }
  async function validate() {
    const d = await postJSON("/api/corefile/validate", { corefile: text });
    if (d.valid) { setStatus("✓ Valid Corefile"); toast.ok("Corefile is valid"); }
    else { setStatus("✗ " + d.error); toast.err(d.error, "Invalid"); }
  }
  async function restart() {
    if (!confirm("Rolling restart of all CoreDNS pods?")) return;
    try { await postJSON("/api/restart", {}); toast.ok("Rollout restart triggered"); } catch (e: any) { toast.err(e.message); }
  }
  async function rollback(id: string) {
    if (!confirm("Roll back the live Corefile to this revision?")) return;
    try { await postJSON("/api/corefile/rollback", { id }); toast.ok("Rolled back"); load(); loadHistory(); } catch (e: any) { toast.err(e.message); }
  }
  async function view(id: string) {
    const d = await getJSON("/api/corefile/history?id=" + encodeURIComponent(id));
    setText(d.corefile); setStatus("Viewing revision " + id + " (not saved)");
  }
  function insert(key: string) {
    const ta = document.getElementById("cf") as HTMLTextAreaElement | null;
    const pos = ta?.selectionStart ?? text.length;
    setText(text.slice(0, pos) + "\n" + SNIPPETS[key] + "\n" + text.slice(pos));
  }
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    a.download = "Corefile"; a.click();
  }
  async function showDiff(id: string) {
    try {
      const d = await getJSON("/api/corefile/history?id=" + encodeURIComponent(id));
      setDiff({ id, ops: lineDiff(d.corefile || "", text) });
    } catch (e: any) { toast.err(e.message); }
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <Panel className="xl:col-span-2" noPad title="Corefile" icon={<FileCode2 size={15} />}
        right={<Pill tone={autoReload ? "ok" : "warn"}>{autoReload ? "auto-reload on" : "manual reload"}</Pill>}>
        <div className="flex flex-wrap items-center gap-2 border-y bg-muted/30 px-4 py-2.5">
          <Button size="sm" variant="primary" onClick={save}><Save size={14} /> Save</Button>
          <Button size="sm" onClick={validate}><Check size={14} /> Validate</Button>
          <Button size="sm" onClick={load}><RefreshCw size={14} /> Revert</Button>
          <Button size="sm" onClick={restart}><RotateCw size={14} /> Restart CoreDNS</Button>
          <Button size="sm" variant="ghost" onClick={download}><Download size={14} /> Download</Button>
          <Button size="sm" variant="ghost" onClick={() => window.open("/api/export", "_blank")} title="Download Corefile + UI config as a portable JSON bundle"><Package size={14} /> Export bundle</Button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 border-b bg-muted/20 px-4 py-2">
          <span className="text-[11.5px] text-muted-foreground">Insert:</span>
          {Object.keys(SNIPPETS).map((k) => (
            <button key={k} onClick={() => insert(k)} className="rounded-full border bg-muted/40 px-2.5 py-1 text-[11.5px] text-muted-foreground hover:border-primary hover:text-foreground">+ {k}</button>
          ))}
        </div>
        <textarea id="cf" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false}
          className="min-h-[480px] w-full resize-y bg-card p-4 font-mono text-[13px] leading-relaxed outline-none" style={{ whiteSpace: "pre", tabSize: 4 }} />
        <div className="flex items-center justify-between border-t px-4 py-2.5 text-[12px] text-muted-foreground">
          <span>{status}</span><span>CoreDNS Caddyfile syntax</span>
        </div>
      </Panel>

      <Panel title="Revision history" subtitle="Every save is versioned (last 20). Roll back anytime." icon={<History size={15} />}>
        {history.length === 0 ? <div className="text-xs text-muted-foreground">No revisions yet.</div> : (
          <div className="flex flex-col gap-2">
            {history.map((e) => (
              <div key={e.id} className="rounded-lg border border-border/60 p-3">
                <div className="flex items-center justify-between"><b className="text-[12.5px]">{fmtDate(e.ts)}</b><Pill>{e.size} B</Pill></div>
                <div className="mb-2 mt-0.5 text-[11.5px] text-muted-foreground">{e.author || "ui"}{e.note ? " · " + e.note : ""}</div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => view(e.id)}>View</Button>
                  <Button size="sm" variant="outline" onClick={() => showDiff(e.id)}><GitCompare size={13} /> Diff</Button>
                  <Button size="sm" variant="outline" onClick={() => rollback(e.id)}><RotateCw size={13} /> Rollback</Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {doctor && (
        <Panel
          className="xl:col-span-3"
          title="Corefile doctor"
          subtitle="Best-practice plugin checks against the live Corefile"
          icon={<Stethoscope size={15} />}
          right={<Pill tone={doctor.score >= doctor.max ? "ok" : doctor.score >= doctor.max - 2 ? "warn" : "err"}>{doctor.score}/{doctor.max} best practices</Pill>}
        >
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
            {(doctor.recommendations ?? []).map((r: any) => (
              <div key={r.plugin} className="flex items-start gap-2.5 rounded-lg border border-border/60 p-3">
                <span className={"mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold " + (r.present ? "bg-success/15 text-success" : r.severity === "warn" ? "bg-warning/15 text-warning" : "bg-muted text-muted-foreground")}>
                  {r.present ? "✓" : "!"}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[12.5px] font-semibold">{r.plugin}</span>
                    {!r.present && <Pill tone={r.severity === "warn" ? "warn" : "default"}>{r.present ? "present" : "missing"}</Pill>}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-muted-foreground">{r.why}</div>
                  {!r.present && SNIPPETS[r.plugin] && (
                    <button onClick={() => insert(r.plugin)} className="mt-1.5 text-[11.5px] text-primary hover:underline">+ insert {r.plugin}</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <DiffDrawer diff={diff} onClose={() => setDiff(null)} />
    </div>
  );
}

function DiffDrawer({ diff, onClose }: { diff: { id: string; ops: DiffOp[] } | null; onClose: () => void }) {
  const stat = diff ? diffStat(diff.ops) : { added: 0, removed: 0 };
  return (
    <Drawer
      open={!!diff}
      onClose={onClose}
      icon={<GitCompare size={18} />}
      title="Compare revision → current editor"
      subtitle={diff ? `+${stat.added} / −${stat.removed} lines` : ""}
      width="max-w-3xl"
    >
      <div className="overflow-auto rounded-md border font-mono text-[12px] leading-relaxed">
        {(diff?.ops ?? []).map((o, i) => (
          <div
            key={i}
            className={
              "whitespace-pre px-3 py-px " +
              (o.type === "add" ? "bg-success/10 text-success" : o.type === "del" ? "bg-destructive/10 text-destructive" : "text-muted-foreground")
            }
          >
            <span className="mr-2 select-none opacity-60">{o.type === "add" ? "+" : o.type === "del" ? "−" : " "}</span>
            {o.text || " "}
          </div>
        ))}
      </div>
    </Drawer>
  );
}
