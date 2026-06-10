import React from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, createHashRouter, RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "./components/ui/Tooltip";
import { App } from "./App";
import { NAV_FLAT } from "./nav";
import { applyTheme, useSettings } from "./lib/store";
import { isDemo, installDemo } from "./lib/demo";
import { DemoBanner } from "./components/DemoBanner";
import "./index.css";

// Demo build: swap in the in-browser mock backend before anything fetches.
if (isDemo()) installDemo();

import { Overview } from "./pages/Overview";
import { Traffic } from "./pages/Traffic";
import { Cache } from "./pages/Cache";
import { Forwarders } from "./pages/Forwarders";
import { Latency } from "./pages/Latency";
import { Metrics } from "./pages/Metrics";
import { DataSources } from "./pages/DataSources";
import { Alerts } from "./pages/Alerts";
import { DnsLive } from "./pages/DnsLive";
import { DnsInsights } from "./pages/DnsInsights";
import { Resolver } from "./pages/Resolver";
import { Services } from "./pages/Services";
import { QueryTool } from "./pages/QueryTool";
import { Corefile } from "./pages/Corefile";
import { Zones } from "./pages/Zones";
import { Blocklist } from "./pages/Blocklist";
import { Pods } from "./pages/Pods";
import { Logs } from "./pages/Logs";
import { Events } from "./pages/Events";
import { Cluster } from "./pages/Cluster";
import { SettingsPage } from "./pages/Settings";

const PAGES: Record<string, React.ComponentType> = {
  overview: Overview,
  traffic: Traffic,
  cache: Cache,
  forwarders: Forwarders,
  latency: Latency,
  metrics: Metrics,
  datasources: DataSources,
  alerts: Alerts,
  dnslive: DnsLive,
  dnsinsights: DnsInsights,
  resolver: Resolver,
  services: Services,
  query: QueryTool,
  corefile: Corefile,
  zones: Zones,
  blocklist: Blocklist,
  pods: Pods,
  logs: Logs,
  events: Events,
  cluster: Cluster,
  settings: SettingsPage,
};

const router = (isDemo() ? createHashRouter : createBrowserRouter)([
  {
    element: <App />,
    children: NAV_FLAT.map((it) =>
      it.path === "/"
        ? { index: true, element: React.createElement(PAGES[it.id]) }
        : { path: it.path.replace(/^\//, ""), element: React.createElement(PAGES[it.id]) }
    ),
  },
]);

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

applyTheme(useSettings.getState().theme);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <RouterProvider router={router} />
        {isDemo() && <DemoBanner />}
      </TooltipProvider>
    </QueryClientProvider>
  </React.StrictMode>
);
