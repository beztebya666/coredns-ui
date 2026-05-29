import { ReactNode, useEffect } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

// Drawer is a lightweight right-hand slide-over (no extra deps). It closes on
// Escape, on backdrop click, and via the header button.
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  icon,
  children,
  width = "max-w-2xl",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  width?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40 animate-in fade-in" onClick={onClose} />
      <div className={cn("relative flex h-full w-full flex-col border-l bg-card shadow-2xl animate-in slide-in-from-right", width)}>
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && <span className="text-muted-foreground">{icon}</span>}
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold">{title}</div>
              {subtitle && <div className="truncate text-[12px] text-muted-foreground">{subtitle}</div>}
            </div>
          </div>
          <button onClick={onClose} className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-5">{children}</div>
      </div>
    </div>
  );
}
