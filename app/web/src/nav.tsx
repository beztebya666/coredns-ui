import {
  LayoutDashboard, Activity, Database, Share2, Timer, Gauge, Plug,
  Network, TerminalSquare, FileCode2, Layers, Boxes, ScrollText, Bell, Server, Settings,
  Radar, BarChart3, Waypoints, BellRing, Ban,
} from "lucide-react";
import { ReactNode } from "react";

export interface NavItem {
  id: string;
  path: string;
  title: string;
  sub: string;
  icon: ReactNode;
}
export interface NavGroup { group: string; items: NavItem[]; }

const I = (C: any) => <C size={18} />;

export const NAV: NavGroup[] = [
  {
    group: "Observability",
    items: [
      { id: "overview", path: "/", title: "Overview", sub: "Live cluster DNS health at a glance", icon: I(LayoutDashboard) },
      { id: "traffic", path: "/traffic", title: "Traffic", sub: "Query types, response codes, protocols & zones", icon: I(Activity) },
      { id: "cache", path: "/cache", title: "Cache", sub: "Cache efficiency, entries & hit ratio", icon: I(Database) },
      { id: "forwarders", path: "/forwarders", title: "Forwarders", sub: "Upstream resolvers — health & latency", icon: I(Share2) },
      { id: "latency", path: "/latency", title: "Latency", sub: "Request-duration distribution & percentiles", icon: I(Timer) },
      { id: "metrics", path: "/metrics", title: "Metrics", sub: "Prometheus scrape targets, catalog & health checks", icon: I(Gauge) },
      { id: "datasources", path: "/datasources", title: "Data Sources", sub: "Built-in scraper + Prometheus connection & metric reconciliation", icon: I(Plug) },
      { id: "alerts", path: "/alerts", title: "Alerts", sub: "Health rules with tunable thresholds, evaluated live", icon: I(BellRing) },
    ],
  },
  {
    group: "DNS Tracing",
    items: [
      { id: "dnslive", path: "/dns/live", title: "DNS Live", sub: "Live per-query stream (dnstap or log plugin) with resolver trace", icon: I(Radar) },
      { id: "dnsinsights", path: "/dns/insights", title: "DNS Insights", sub: "Traffic & latency by namespace, service, client & name", icon: I(BarChart3) },
      { id: "resolver", path: "/resolver", title: "Resolver", sub: "CoreDNS, kube-dns, pod & Linux host resolver config", icon: I(Waypoints) },
    ],
  },
  {
    group: "Discovery",
    items: [
      { id: "services", path: "/services", title: "Services & DNS", sub: "Live search across cluster Services and DNS names", icon: I(Network) },
      { id: "query", path: "/query", title: "Query Tool", sub: "Resolve any record through CoreDNS (dig)", icon: I(TerminalSquare) },
    ],
  },
  {
    group: "Configuration",
    items: [
      { id: "corefile", path: "/corefile", title: "Corefile", sub: "View, edit, validate & roll back the Corefile", icon: I(FileCode2) },
      { id: "zones", path: "/zones", title: "Zones & Plugins", sub: "Structured view of server blocks & plugins", icon: I(Layers) },
      { id: "blocklist", path: "/blocklist", title: "Blocklist", sub: "Sinkhole domains to NXDOMAIN via the Corefile", icon: I(Ban) },
    ],
  },
  {
    group: "Operations",
    items: [
      { id: "pods", path: "/pods", title: "Pods & Scaling", sub: "CoreDNS pods, scaling & rollout", icon: I(Boxes) },
      { id: "logs", path: "/logs", title: "Logs", sub: "Live CoreDNS pod logs", icon: I(ScrollText) },
      { id: "events", path: "/events", title: "Events", sub: "Kubernetes events for kube-system", icon: I(Bell) },
    ],
  },
  {
    group: "System",
    items: [
      { id: "cluster", path: "/cluster", title: "Cluster", sub: "Inventory & DNS-load context", icon: I(Server) },
      { id: "settings", path: "/settings", title: "Settings", sub: "Theme, refresh rate & about", icon: I(Settings) },
    ],
  },
];

export const NAV_FLAT: NavItem[] = NAV.flatMap((g) => g.items);
export const byPath = (p: string) => NAV_FLAT.find((n) => n.path === p) ?? NAV_FLAT[0];
