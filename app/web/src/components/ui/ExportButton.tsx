import * as DM from "@radix-ui/react-dropdown-menu";
import { Download, ChevronDown } from "lucide-react";
import { exportCSV, exportJSON, Column } from "@/lib/export";

export function ExportButton({ rows, columns, name }: { rows: any[]; columns: Column[]; name: string }) {
  const n = rows?.length ?? 0;
  return (
    <DM.Root>
      <DM.Trigger className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-muted/40 px-2.5 text-xs font-semibold outline-none transition hover:bg-muted/70 disabled:opacity-50" disabled={n === 0}>
        <Download size={13} /> Export <ChevronDown size={12} className="text-muted-foreground" />
      </DM.Trigger>
      <DM.Portal>
        <DM.Content sideOffset={6} align="end" className="z-50 min-w-[150px] rounded-lg border bg-popover p-1.5 shadow-[0_24px_50px_-20px_rgb(0_0_0/0.7)] animate-in">
          <DM.Item onSelect={() => exportCSV(name, rows, columns)} className="flex cursor-pointer items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-[13px] outline-none data-[highlighted]:bg-muted">
            CSV <span className="text-[11px] text-muted-foreground">{n} rows</span>
          </DM.Item>
          <DM.Item onSelect={() => exportJSON(name, rows)} className="flex cursor-pointer items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-[13px] outline-none data-[highlighted]:bg-muted">
            JSON
          </DM.Item>
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}
