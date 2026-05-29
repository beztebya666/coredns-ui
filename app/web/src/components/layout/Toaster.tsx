import { CheckCircle2, XCircle, Info, X } from "lucide-react";
import { useToasts } from "@/lib/toast";
import { cn } from "@/lib/cn";

export function Toaster() {
  const { toasts, remove } = useToasts();
  return (
    <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2.5">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            "flex min-w-[260px] max-w-sm animate-in items-start gap-3 rounded-lg border bg-popover px-3.5 py-3 shadow-[0_24px_50px_-20px_rgb(0_0_0/0.7)]",
            "border-l-[3px]",
            t.kind === "ok" && "border-l-success",
            t.kind === "err" && "border-l-destructive",
            t.kind === "info" && "border-l-primary"
          )}
        >
          <span className="mt-0.5">
            {t.kind === "ok" ? <CheckCircle2 size={16} className="text-success" /> : t.kind === "err" ? <XCircle size={16} className="text-destructive" /> : <Info size={16} className="text-primary" />}
          </span>
          <div className="min-w-0 flex-1">
            {t.title && <div className="text-[13px] font-semibold">{t.title}</div>}
            <div className="break-words text-[12.5px] text-muted-foreground">{t.msg}</div>
          </div>
          <button onClick={() => remove(t.id)} className="text-muted-foreground hover:text-foreground">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
