import { NavLink } from "react-router-dom";
import { NAV } from "@/nav";
import { cn } from "@/lib/cn";
import { Globe } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { Dot } from "@/components/ui/Pill";

export function Sidebar() {
  const { data: health } = usePoll<any>("/api/health", { interval: 4000 });
  const up = health?.coreDnsUp;
  return (
    <aside className="sticky top-0 hidden h-screen w-[252px] flex-none flex-col border-r bg-card/60 md:flex">
      <div className="flex items-center gap-3 border-b px-5 py-4">
        <div className="grid size-9 flex-none place-items-center rounded-xl bg-gradient-to-br from-primary to-chart-5 text-white shadow-[0_6px_16px_-6px_hsl(var(--primary)/0.7)]">
          <Globe size={19} />
        </div>
        <div className="leading-tight">
          <div className="text-[15px] font-bold tracking-tight">coredns-ui</div>
          <div className="text-[11px] text-muted-foreground">CoreDNS control plane</div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 no-scrollbar">
        {NAV.map((g) => (
          <div key={g.group} className="mb-4">
            <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground/70">{g.group}</div>
            {g.items.map((it) => (
              <NavLink
                key={it.id}
                to={it.path}
                end={it.path === "/"}
                title={it.sub}
                className={({ isActive }) =>
                  cn(
                    "relative my-0.5 flex items-center gap-3 rounded-md px-3 py-2 text-[13.5px] font-medium transition-colors",
                    isActive ? "bg-primary/15 text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                    "[&.active]:before:absolute [&.active]:before:-left-3 [&.active]:before:top-2 [&.active]:before:bottom-2 [&.active]:before:w-[3px] [&.active]:before:rounded-r [&.active]:before:bg-primary",
                    "[&>svg]:text-muted-foreground/80 [&.active>svg]:text-primary hover:[&>svg]:text-primary"
                  )
                }
              >
                {it.icon}
                <span>{it.title}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="border-t px-4 py-3 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <Dot tone={up ? "ok" : "err"} pulse={up} />
          {up ? "connected" : "degraded"} · scrape {health?.scrapeInterval ?? "—"}s
        </span>
      </div>
    </aside>
  );
}
