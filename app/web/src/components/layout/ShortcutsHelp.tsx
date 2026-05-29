import { useEffect, useState } from "react";
import { Keyboard, X } from "lucide-react";

const SHORTCUTS: { keys: string[]; desc: string }[] = [
  { keys: ["⌘", "K"], desc: "Open the command palette (navigate & quick actions)" },
  { keys: ["Ctrl", "K"], desc: "Command palette (Windows/Linux)" },
  { keys: ["?"], desc: "Toggle this shortcuts help" },
  { keys: ["Esc"], desc: "Close the palette, a drawer or this dialog" },
  { keys: ["Click row"], desc: "Drill down — Live → trace, Insights → filtered Live, Pods → detail" },
];

function isTyping(el: EventTarget | null): boolean {
  const t = el as HTMLElement | null;
  if (!t) return false;
  const tag = t.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || t.isContentEditable;
}

export function ShortcutsHelp() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); return; }
      if (e.key === "?" && !isTyping(e.target)) { e.preventDefault(); setOpen((o) => !o); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
      <div className="relative w-full max-w-md rounded-xl border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b px-5 py-3.5">
          <div className="flex items-center gap-2 text-[14px] font-semibold"><Keyboard size={16} className="text-muted-foreground" /> Keyboard shortcuts</div>
          <button onClick={() => setOpen(false)} className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Close"><X size={16} /></button>
        </div>
        <div className="flex flex-col gap-2.5 p-5">
          {SHORTCUTS.map((s, i) => (
            <div key={i} className="flex items-center justify-between gap-4">
              <span className="text-[13px] text-muted-foreground">{s.desc}</span>
              <span className="flex shrink-0 gap-1">
                {s.keys.map((k) => (
                  <kbd key={k} className="rounded-md border bg-muted/50 px-2 py-0.5 font-mono text-[11px] font-semibold shadow-sm">{k}</kbd>
                ))}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
