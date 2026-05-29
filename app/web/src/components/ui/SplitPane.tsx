import { ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * Horizontal, draggable split. On large screens the user drags the divider to
 * resize left/right (persisted in localStorage). Below `lg` it stacks vertically.
 */
export function SplitPane({
  id,
  left,
  right,
  initial = 60,
  min = 28,
  max = 78,
  leftClassName,
  rightClassName,
}: {
  id: string;
  left: ReactNode;
  right: ReactNode;
  initial?: number;
  min?: number;
  max?: number;
  leftClassName?: string;
  rightClassName?: string;
}) {
  const key = "cdui.split." + id;
  const [pct, setPct] = useState<number>(() => {
    const v = Number(localStorage.getItem(key));
    return v >= min && v <= max ? v : initial;
  });
  const wrap = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragging.current || !wrap.current) return;
      const r = wrap.current.getBoundingClientRect();
      let p = ((e.clientX - r.left) / r.width) * 100;
      p = Math.max(min, Math.min(max, p));
      setPct(p);
    };
    const onUp = () => {
      if (dragging.current) {
        dragging.current = false;
        document.body.style.userSelect = "";
        document.body.style.cursor = "";
        localStorage.setItem(key, String(Math.round(pct)));
      }
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [pct, key, min, max]);

  const start = () => {
    dragging.current = true;
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
  };

  return (
    <div ref={wrap} className="flex flex-col lg:flex-row" style={{ ["--split" as any]: pct + "%" }}>
      <div className={cn("min-w-0 lg:[flex-basis:var(--split)]", leftClassName)}>{left}</div>
      <div
        onMouseDown={start}
        onDoubleClick={() => { setPct(initial); localStorage.setItem(key, String(initial)); }}
        title="Drag to resize · double-click to reset"
        className="group relative hidden w-px flex-none cursor-col-resize bg-border lg:block"
      >
        <span className="absolute inset-y-0 -left-1.5 -right-1.5" />
        <span className="absolute left-1/2 top-1/2 h-8 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-border transition-colors group-hover:bg-primary" />
      </div>
      <div className={cn("min-w-0 flex-1", rightClassName)}>{right}</div>
    </div>
  );
}
