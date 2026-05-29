import { useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Search, Sun, Moon, RefreshCw } from "lucide-react";
import { byPath } from "@/nav";
import { useSettings } from "@/lib/store";
import { usePalette } from "./CommandPalette";
import { usePoll } from "@/lib/usePoll";
import { Segmented } from "@/components/ui/Segmented";
import { Button } from "@/components/ui/Button";
import { Dot } from "@/components/ui/Pill";

// Data only changes as fast as the collector scrapes CoreDNS (default 5s), so
// polling faster is pointless. These are sane intervals for a production cluster.
const REFRESH_OPTS = [
  { label: "5s", value: 5000 },
  { label: "10s", value: 10000 },
  { label: "30s", value: 30000 },
  { label: "1m", value: 60000 },
  { label: "off", value: 0 },
];

export function Topbar() {
  const loc = useLocation();
  const page = byPath(loc.pathname);
  const { theme, toggleTheme, refreshMs, setRefreshMs } = useSettings();
  const setOpen = usePalette((s) => s.setOpen);
  const qc = useQueryClient();
  const { data: health } = usePoll<any>("/api/health", { interval: 4000 });
  const up = health?.coreDnsUp;

  return (
    <header className="sticky top-0 z-20 flex items-center gap-4 border-b bg-background/80 px-6 py-3.5 backdrop-blur-0">
      <div className="min-w-0">
        <h1 className="truncate text-[20px] font-bold tracking-tight">{page.title}</h1>
        <div className="truncate text-[12.5px] text-muted-foreground">{page.sub}</div>
      </div>
      <div className="flex-1" />

      <button
        onClick={() => setOpen(true)}
        className="hidden items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-[13px] text-muted-foreground transition hover:bg-muted/70 md:flex"
      >
        <Search size={15} />
        <span>Search…</span>
        <kbd className="ml-2 rounded border bg-background px-1.5 py-0.5 text-[10px]">⌘K</kbd>
      </button>

      <span className="hidden items-center gap-2 text-[12.5px] text-muted-foreground lg:flex">
        <Dot tone={up ? "ok" : "err"} pulse={up} />
        {up ? "CoreDNS healthy" : "CoreDNS down"}
      </span>

      <Segmented options={REFRESH_OPTS} value={refreshMs} onChange={setRefreshMs} />

      <Button variant="ghost" size="icon" onClick={toggleTheme} title="Toggle theme">
        {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
      </Button>
      <Button variant="default" size="icon" onClick={() => qc.invalidateQueries()} title="Refresh now">
        <RefreshCw size={16} />
      </Button>
    </header>
  );
}
