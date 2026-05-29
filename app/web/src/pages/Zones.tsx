import { Layers } from "lucide-react";
import { usePoll } from "@/lib/usePoll";
import { ServerBlock } from "@/lib/types";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/Misc";

const PLUGIN_DOCS: Record<string, string> = {
  errors: "Logs errors to standard output.",
  health: "Enables an HTTP /health endpoint for liveness.",
  ready: "Reports readiness on :8181 once all plugins are ready.",
  kubernetes: "Serves cluster DNS for Kubernetes Services and Pods.",
  prometheus: "Exposes CoreDNS metrics in Prometheus format.",
  forward: "Forwards queries to upstream resolvers (proxy).",
  cache: "Caches DNS responses (positive & negative) by TTL.",
  loop: "Detects and prevents simple forwarding loops.",
  reload: "Hot-reloads the Corefile on change — no restart needed.",
  loadbalance: "Shuffles A/AAAA records for round-robin balancing.",
  hosts: "Serves records from an inline hosts file.",
  file: "Serves a zone from an RFC 1035 master file.",
  etcd: "Reads zone data from an etcd backend.",
  rewrite: "Rewrites queries (name, type, class) before processing.",
  template: "Synthesises responses from a Go template.",
  log: "Logs every query (access log).",
  bind: "Binds the server to specific interfaces/IPs.",
  autopath: "Optimises pod search-path resolution to cut round-trips.",
  acl: "Allow/deny queries by source IP.",
  any: "Blocks ANY queries (returns HINFO).",
  whoami: "Returns the client's IP/port (debug).",
  dnssec: "Signs responses on the fly (online DNSSEC).",
  nsid: "Adds an NSID EDNS0 option identifying the server.",
};

export function Zones() {
  const { data } = usePoll<{ blocks: ServerBlock[]; plugins: string[] }>("/api/zones", { interval: 10000 });
  const blocks = data?.blocks ?? [];
  return (
    <div className="flex flex-col gap-4">
      {blocks.length === 0 ? (
        <Card><EmptyState icon={<Layers size={28} />} title="No server blocks parsed" /></Card>
      ) : (
        blocks.map((b, bi) => (
          <Card key={bi} className="overflow-hidden p-0">
            <div className="flex items-center gap-2.5 border-b bg-muted/30 px-5 py-3.5">
              <Layers size={16} className="text-muted-foreground" />
              <span className="font-mono text-[14px] font-semibold">{(b.zones ?? []).join(" ") || "(default)"}</span>
              <Pill tone="info">{(b.plugins ?? []).length} plugins</Pill>
            </div>
            <div className="grid gap-2 p-4">
              {(b.plugins ?? []).map((p, pi) => (
                <div key={pi} className="flex items-start gap-3 rounded-lg border border-border/60 bg-muted/20 px-3.5 py-3">
                  <span className="min-w-[128px] font-mono text-[13px] font-bold text-primary">{p.name}</span>
                  <div className="min-w-0 flex-1">
                    {p.args && <div className="font-mono text-[12.5px]">{p.args}</div>}
                    <div className="mt-0.5 text-[12px] text-muted-foreground">{PLUGIN_DOCS[p.name] || "CoreDNS plugin."}</div>
                    {p.body && p.body.length > 0 && (
                      <pre className="mt-2 max-h-40 overflow-auto rounded-md border bg-card p-2.5 font-mono text-[12px]">{p.body.join("\n")}</pre>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ))
      )}
    </div>
  );
}
