export interface ClusterInfo {
  k8sVersion: string;
  nodes: number;
  nodesReady: number;
  namespaces: number;
  services: number;
  endpoints: number;
  pods: number;
  podsRunning: number;
}

export interface Overview {
  coredns: {
    version: string;
    desiredReplicas: number;
    readyReplicas: number;
    availableReplicas: number;
    pods: number;
    healthyPods: number;
    restarts: number;
  };
  rates: Record<string, number>;
  latency: Record<string, number>;
  cache: Record<string, number>;
  totals: Record<string, number>;
  process: Record<string, number>;
  cluster: ClusterInfo;
  scrapeIntervalSec: number;
  collectorUptimeSec: number;
}

export interface Timeseries {
  intervalSec: number;
  ts: number[];
  series: Record<string, number[]>;
}

export interface Bucket { le: number; count: number; }

export interface Upstream {
  to: string;
  requests: number;
  byRcode: Record<string, number>;
  failures: number;
  avgMs: number;
  healthy: boolean;
}

export interface PodMetric {
  name: string;
  ip: string;
  metrics: {
    up: boolean;
    version: string;
    requestsTotal: number;
    memBytes: number;
    goroutines: number;
    cpuSeconds: number;
    [k: string]: any;
  };
  scrapeMs?: number;
  samples?: number;
  err?: string;
}

export interface Metrics {
  ts: number;
  requestsByType: Record<string, number>;
  responsesByRcode: Record<string, number>;
  requestsByProto: Record<string, number>;
  requestsByZone: Record<string, number>;
  cache: { hits: number; misses: number; requests: number; entries: number };
  forward: { requests: number; byRcode: Record<string, number>; upstreams: Record<string, Upstream> };
  histogram: { buckets: Bucket[]; sum: number; count: number; p50: number; p90: number; p99: number };
  pods: PodMetric[];
  panics: number;
}

export interface PodInfo {
  name: string; namespace: string; node: string; ip: string;
  phase: string; ready: boolean; restarts: number; image: string;
  ageSec: number; startTime: string;
}

export interface EventItem {
  type: string; reason: string; object: string; message: string;
  count: number; component: string; ageSec: number; lastSeen: string;
}

export interface Target {
  pod: string; ip: string; endpoint: string; up: boolean;
  lastScrapeAgeSec: number; scrapeMs: number; samples: number; err: string;
}

export interface CatalogMetric {
  name: string; type: string; help: string; value: number; unit: string; group: string;
}

export interface HealthCheck {
  id: string; label: string; status: "ok" | "warn" | "err"; detail: string;
}

export interface ServiceItem {
  name: string; namespace: string; type: string; clusterIP: string;
  ports: string; fqdn: string; endpoints: number;
}

export interface ServicesResp {
  items: ServiceItem[];
  total: number;
  scanned: number;
  truncated: boolean;
}

export interface HistoryEntry {
  id: string; ts: string; author: string; size: number; note: string;
}

export interface QueryRecord { name: string; ttl: number; type: string; class: string; data: string; }
export interface QueryResult {
  server: string; proto: string; question: string; qtype: string; rcode: string;
  timeMs: number; answer: QueryRecord[]; authority: QueryRecord[]; additional: QueryRecord[];
  flags: string[]; msgSize: number; raw: string; error?: string;
}

export interface ServerBlock {
  zones: string[];
  plugins: { name: string; args: string; body?: string[] }[];
}
