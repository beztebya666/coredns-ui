import { Share2 } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { useSettings } from "@/lib/store";
import { Metrics, Timeseries, Upstream } from "@/lib/types";
import { Panel } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { TimeArea } from "@/components/charts/TimeArea";
import { Table, TableWrap, Th, Td, Tr } from "@/components/ui/Table";
import { EmptyState } from "@/components/ui/Misc";
import { RangeSeg } from "./_shared";
import { CHART } from "@/lib/colors";
import { fmtNum, fmtMs } from "@/lib/format";

export function Forwarders() {
  const range = useSettings((s) => s.range);
  const { data: ts } = usePoll<Timeseries>(`/api/timeseries?range=${range}`);
  const { data: m } = usePoll<Metrics>("/api/metrics");
  const ups: Upstream[] = Object.values(m?.forward?.upstreams ?? {});

  return (
    <div className="flex flex-col gap-4">
      <Panel title="Forward rate" subtitle="Queries forwarded to upstream resolvers" icon={<Share2 size={15} />} right={<RangeSeg />}>
        <TimeArea ts={ts?.ts ?? []} height={200} yFmt={(v) => fmtNum(v, 0)} series={[{ key: "fwd", label: "forward/s", color: CHART[5], values: ts?.series?.forwardQps ?? [] }]} />
      </Panel>

      <Panel title="Upstream resolvers" subtitle="Auto-discovered from the forward / proxy plugin" noPad>
        {ups.length === 0 ? (
          <EmptyState title="No forwarders active yet" hint="No upstream traffic observed. Resolve an external name in the Query tool to populate this." />
        ) : (
          <TableWrap className="rounded-none border-0 border-t">
            <Table>
              <thead>
                <tr>
                  <Th>Upstream</Th><Th>Requests</Th><Th>Avg latency</Th><Th>HC failures</Th><Th>Response codes</Th><Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {ups.map((u) => (
                  <Tr key={u.to}>
                    <Td className="font-mono">{u.to}</Td>
                    <Td className="tabnums">{fmtNum(u.requests, 0)}</Td>
                    <Td className="tabnums">{fmtMs(u.avgMs)}</Td>
                    <Td className="tabnums">{fmtNum(u.failures, 0)}</Td>
                    <Td>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(u.byRcode ?? {}).filter(([, v]) => v > 0).map(([k, v]) => (
                          <Pill key={k} tone={k === "NOERROR" ? "ok" : k === "SERVFAIL" ? "err" : "default"}>{k} {fmtNum(v, 0)}</Pill>
                        ))}
                      </div>
                    </Td>
                    <Td>{u.healthy ? <Pill tone="ok">healthy</Pill> : <Pill tone="err">unhealthy</Pill>}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Panel>
    </div>
  );
}
