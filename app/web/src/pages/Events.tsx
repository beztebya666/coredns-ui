import { useState } from "react";
import { Bell } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { useDebounced } from "@/lib/useDebounced";
import { EventItem } from "@/lib/types";
import { Panel } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Segmented } from "@/components/ui/Segmented";
import { SearchInput } from "@/components/ui/SearchInput";
import { Table, TableWrap, Th, Td, Tr } from "@/components/ui/Table";
import { ExportButton } from "@/components/ui/ExportButton";
import { ago } from "@/lib/format";

export function Events() {
  const { data } = usePoll<EventItem[]>("/api/events", { interval: 5000 });
  const [filter, setFilter] = useState<"all" | "Warning" | "Normal">("all");
  const [q, setQ] = useState("");
  const qd = useDebounced(q, 150).toLowerCase();

  const events = (data ?? []).filter((e) => {
    if (filter !== "all" && e.type !== filter) return false;
    if (qd && !(`${e.reason} ${e.object} ${e.message}`.toLowerCase().includes(qd))) return false;
    return true;
  });

  return (
    <Panel title="kube-system events" icon={<Bell size={15} />} noPad
      right={
        <div className="flex items-center gap-2">
          <Segmented value={filter} onChange={setFilter as any} options={[{ label: "All", value: "all" }, { label: "Warnings", value: "Warning" }, { label: "Normal", value: "Normal" }]} />
          <SearchInput value={q} onChange={setQ} placeholder="Filter events…" className="w-56" />
          <ExportButton rows={events} name="events" columns={[{ key: "type", label: "type" }, { key: "reason", label: "reason" }, { key: "object", label: "object" }, { key: "message", label: "message" }, { key: "count", label: "count" }, { key: "lastSeen", label: "lastSeen" }]} />
        </div>
      }
    >
      <TableWrap className="rounded-none border-0 border-t">
        <Table>
          <thead><tr><Th>Type</Th><Th>Reason</Th><Th>Object</Th><Th>Message</Th><Th>Count</Th><Th>Age</Th></tr></thead>
          <tbody>
            {events.length === 0 ? <tr><td colSpan={6} className="py-10 text-center text-sm text-muted-foreground">No events.</td></tr> :
              events.map((e, i) => (
                <Tr key={i}>
                  <Td><Pill tone={e.type === "Warning" ? "warn" : "ok"}>{e.type}</Pill></Td>
                  <Td className="whitespace-nowrap">{e.reason}</Td>
                  <Td className="whitespace-nowrap font-mono text-[12px]">{e.object}</Td>
                  <Td>{e.message}</Td>
                  <Td className="tabnums">{e.count}</Td>
                  <Td className="whitespace-nowrap">{ago(e.ageSec)}</Td>
                </Tr>
              ))}
          </tbody>
        </Table>
      </TableWrap>
    </Panel>
  );
}
