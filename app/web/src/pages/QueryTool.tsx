import { useState } from "react";
import { Play, TerminalSquare } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { postJSON } from "@/lib/api";
import { QueryResult, QueryRecord } from "@/lib/types";
import { Panel } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { Table, TableWrap, Th, Td, Tr } from "@/components/ui/Table";
import { EmptyState, Spinner } from "@/components/ui/Misc";
import { fmtMs } from "@/lib/format";

interface QTypes { types: string[]; presets: string[]; }

function RecTable({ title, recs }: { title: string; recs: QueryRecord[] }) {
  if (!recs?.length) return null;
  return (
    <div>
      <div className="mb-1.5 mt-3 text-[12px] font-semibold text-muted-foreground">{title} <span className="font-normal">({recs.length})</span></div>
      <TableWrap>
        <Table>
          <thead><tr><Th>Name</Th><Th>TTL</Th><Th>Type</Th><Th>Data</Th></tr></thead>
          <tbody>
            {recs.map((r, i) => (
              <Tr key={i}>
                <Td className="font-mono text-[12px]">{r.name}</Td>
                <Td className="tabnums">{r.ttl}</Td>
                <Td><Pill tone="info">{r.type}</Pill></Td>
                <Td className="font-mono text-[12px]">{r.data}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </TableWrap>
    </div>
  );
}

export function QueryTool() {
  const { data: qt } = usePoll<QTypes>("/api/querytypes", { interval: 0 });
  const [name, setName] = useState("kubernetes.default.svc.cluster.local");
  const [type, setType] = useState("A");
  const [server, setServer] = useState("10.96.0.10:53");
  const [proto, setProto] = useState("udp");
  const [result, setResult] = useState<QueryResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [hist, setHist] = useState<{ q: any; r: QueryResult }[]>([]);

  async function run() {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const r = await postJSON<QueryResult>("/api/query", { name: name.trim(), type, server: server.trim(), proto });
      setResult(r);
      setHist((h) => [{ q: { name, type, server, proto }, r }, ...h].slice(0, 12));
    } catch (e: any) {
      setResult({ error: e.message } as any);
    } finally {
      setBusy(false);
    }
  }

  const typeOpts = (qt?.types ?? ["A", "AAAA", "CNAME", "MX", "TXT", "SRV", "NS", "PTR", "SOA"]).map((t) => ({ label: t, value: t }));

  return (
    <div className="flex flex-col gap-4">
      <Panel title="DNS query" subtitle="Resolve any record through CoreDNS or a custom server" icon={<TerminalSquare size={15} />}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-[260px] flex-1 flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
            Name to resolve
            <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && run()}
              className="h-9 rounded-md border bg-muted/40 px-3 text-[13px] outline-none focus:border-primary focus:ring-2 focus:ring-ring/40" />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">Type<Select value={type} onChange={setType} options={typeOpts} className="w-28" /></label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
            DNS server
            <input value={server} onChange={(e) => setServer(e.target.value)}
              className="h-9 w-44 rounded-md border bg-muted/40 px-3 text-[13px] outline-none focus:border-primary focus:ring-2 focus:ring-ring/40" />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">Protocol<Select value={proto} onChange={setProto} options={[{ label: "UDP", value: "udp" }, { label: "TCP", value: "tcp" }]} className="w-24" /></label>
          <Button variant="primary" onClick={run} disabled={busy}>{busy ? <Spinner /> : <Play size={15} />} Resolve</Button>
        </div>
        {qt?.presets && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">Presets:</span>
            {qt.presets.map((p) => (
              <button key={p} onClick={() => { setName(p); }} className="rounded-full border bg-muted/40 px-2.5 py-1 text-[11.5px] text-muted-foreground hover:border-primary hover:text-foreground">{p}</button>
            ))}
          </div>
        )}
      </Panel>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel className="xl:col-span-2" title="Result">
          {!result ? (
            <EmptyState icon={<TerminalSquare size={28} />} title="Run a query" hint="Enter a name and hit Resolve." />
          ) : result.error ? (
            <EmptyState title="Query failed" hint={result.error} />
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone={result.rcode === "NOERROR" ? "ok" : "err"}>{result.rcode}</Pill>
                {result.flags?.map((f) => <Pill key={f}>{f}</Pill>)}
                <Pill tone="purple">{fmtMs(result.timeMs)}</Pill>
                <Pill>{result.msgSize} bytes</Pill>
                <span className="text-xs text-muted-foreground">@{result.server} {result.proto}</span>
              </div>
              <RecTable title="Answer" recs={result.answer} />
              <RecTable title="Authority" recs={result.authority} />
              <RecTable title="Additional" recs={result.additional} />
              <details className="mt-2">
                <summary className="cursor-pointer text-xs text-muted-foreground">Raw response</summary>
                <pre className="mt-2 max-h-80 overflow-auto rounded-md border bg-muted/30 p-3 font-mono text-[12px]">{result.raw}</pre>
              </details>
            </div>
          )}
        </Panel>

        <Panel title="Recent queries">
          {hist.length === 0 ? <div className="text-xs text-muted-foreground">No queries yet.</div> : (
            <div className="flex flex-col gap-1.5">
              {hist.map((h, i) => (
                <button key={i} onClick={() => { setName(h.q.name); setType(h.q.type); setServer(h.q.server); setProto(h.q.proto); }}
                  className="flex items-center justify-between gap-2 rounded-md border border-border/60 px-3 py-2 text-left hover:bg-muted/40">
                  <span className="truncate font-mono text-[12px]">{h.q.type} {h.q.name}</span>
                  <Pill tone={h.r.rcode === "NOERROR" ? "ok" : "err"}>{h.r.rcode || "ERR"}</Pill>
                </button>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
