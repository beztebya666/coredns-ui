/* app.js — coredns-ui single-page app. Vanilla JS, no build step. */
(function () {
  "use strict";
  const C = window.Charts;
  const P = C.PALETTE;

  /* ---------------- icons ---------------- */
  const ICON = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
    activity: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 5v14a9 3 0 0 1-18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
    forward: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.6" y1="10.5" x2="15.4" y2="6.5"/><line x1="8.6" y1="13.5" x2="15.4" y2="17.5"/>',
    timer: '<line x1="10" y1="2" x2="14" y2="2"/><line x1="12" y1="14" x2="15" y2="11"/><circle cx="12" cy="14" r="8"/>',
    terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M10 12.5 8 14.5l2 2"/><path d="m14 12.5 2 2-2 2"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    box: '<path d="M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.3 7 12 12 20.7 7"/><line x1="12" y1="22" x2="12" y2="12"/>',
    scroll: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    server: '<rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
    play: '<polygon points="6 3 20 12 6 21 6 3"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
    rotate: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
    sun: '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.2" y1="4.2" x2="5.6" y2="5.6"/><line x1="18.4" y1="18.4" x2="19.8" y2="19.8"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.2" y1="19.8" x2="5.6" y2="18.4"/><line x1="18.4" y1="5.6" x2="19.8" y2="4.2"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    minus: '<line x1="5" y1="12" x2="19" y2="12"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  };
  function icon(name, cls) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${cls||''}">${ICON[name]||''}</svg>`;
  }

  /* ---------------- state + utils ---------------- */
  const App = {
    state: {
      theme: localStorage.getItem("cdui.theme") || "dark",
      refreshMs: parseInt(localStorage.getItem("cdui.refresh") || "3000", 10),
      tsRange: localStorage.getItem("cdui.range") || "15m",
    },
    timers: [],
  };

  async function api(path, opts) {
    const res = await fetch(path, Object.assign({ headers: { "Content-Type": "application/json" } }, opts));
    const txt = await res.text();
    let data = null;
    try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = { error: txt }; }
    if (!res.ok) throw new Error((data && data.error) || res.statusText);
    return data;
  }
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  function elFrom(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function num(n, d) { if (n == null || isNaN(n)) return "—"; return Number(n).toFixed(d == null ? 0 : d); }
  function pct(n, d) { if (n == null || isNaN(n)) return "—"; return (n * 100).toFixed(d == null ? 1 : d) + "%"; }
  function ms(n, d) { if (n == null || isNaN(n)) return "—"; return num(n, d == null ? 2 : d) + " ms"; }
  function ago(sec) {
    if (sec == null) return "—";
    sec = Math.max(0, sec | 0);
    if (sec < 60) return sec + "s";
    if (sec < 3600) return Math.floor(sec / 60) + "m " + (sec % 60) + "s";
    if (sec < 86400) return Math.floor(sec / 3600) + "h " + Math.floor((sec % 3600) / 60) + "m";
    return Math.floor(sec / 86400) + "d " + Math.floor((sec % 86400) / 3600) + "h";
  }

  let toastN = 0;
  function toast(msg, kind, title) {
    const id = "t" + (++toastN);
    const t = elFrom(`<div class="toast ${kind || ''}" id="${id}">${title ? `<div class="tt">${esc(title)}</div>` : ""}<div>${esc(msg)}</div></div>`);
    $("#toasts").appendChild(t);
    setTimeout(() => { t.style.opacity = "0"; t.style.transition = "opacity .3s"; setTimeout(() => t.remove(), 300); }, kind === "err" ? 6000 : 3500);
  }

  function clearTimers() { App.timers.forEach((id) => clearInterval(id)); App.timers = []; }
  function poll(fn, ms2) {
    const run = async () => { try { await fn(); } catch (e) { /* swallow per-tick */ } };
    run();
    const id = setInterval(run, ms2 || App.state.refreshMs);
    App.timers.push(id);
  }

  /* ---------------- nav ---------------- */
  const NAV = [
    { group: "Observability", items: [
      { id: "overview", title: "Overview", icon: "grid", sub: "Live cluster DNS health at a glance" },
      { id: "traffic", title: "Traffic", icon: "activity", sub: "Query types, response codes, protocols & zones" },
      { id: "cache", title: "Cache", icon: "database", sub: "Cache efficiency, entries, hit ratio" },
      { id: "forwarders", title: "Forwarders", icon: "forward", sub: "Upstream resolvers health & latency" },
      { id: "latency", title: "Latency", icon: "timer", sub: "Request duration distribution & percentiles" },
    ]},
    { group: "Tools", items: [
      { id: "query", title: "Query Tool", icon: "terminal", sub: "Resolve any record through CoreDNS (dig)" },
      { id: "corefile", title: "Corefile", icon: "file", sub: "View, edit, validate & roll back the Corefile" },
      { id: "zones", title: "Zones & Plugins", icon: "layers", sub: "Structured view of server blocks & plugins" },
    ]},
    { group: "Operations", items: [
      { id: "pods", title: "Pods & Scaling", icon: "box", sub: "CoreDNS pods, scaling & rollout" },
      { id: "logs", title: "Logs", icon: "scroll", sub: "Live CoreDNS pod logs" },
      { id: "events", title: "Events", icon: "bell", sub: "Kubernetes events for kube-system" },
    ]},
    { group: "Cluster", items: [
      { id: "cluster", title: "Cluster", icon: "server", sub: "Inventory & DNS load context" },
      { id: "settings", title: "Settings", icon: "settings", sub: "Theme, refresh rate & about" },
    ]},
  ];
  const PAGE_BY_ID = {};
  NAV.forEach((g) => g.items.forEach((it) => (PAGE_BY_ID[it.id] = it)));

  /* ---------------- layout ---------------- */
  function renderLayout() {
    document.documentElement.setAttribute("data-theme", App.state.theme);
    const navHtml = NAV.map((g) => `
      <div class="nav-group">
        <h6>${g.group}</h6>
        ${g.items.map((it) => `<a data-route="${it.id}" title="${esc(it.sub)}">${icon(it.icon)}<span>${it.title}</span></a>`).join("")}
      </div>`).join("");

    const app = $("#app");
    app.innerHTML = `
      <div class="app">
        <aside class="sidebar">
          <div class="brand">
            <div class="logo">${icon("globe")}</div>
            <div>coredns-ui<small>CoreDNS control plane</small></div>
          </div>
          <nav class="nav">${navHtml}</nav>
          <div style="padding:12px 14px;border-top:1px solid var(--border-soft);font-size:11px;color:var(--muted-2)">
            <span id="footHealth" class="live"><span class="dot"></span> connecting…</span>
          </div>
        </aside>
        <div class="main">
          <header class="topbar">
            <div><h1 id="pgTitle">—</h1><div class="sub" id="pgSub"></div></div>
            <div class="spacer"></div>
            <span class="live" id="liveInd"><span class="dot" id="liveDot"></span> <span id="liveText">live</span></span>
            <div class="seg" id="refreshSeg" title="Auto-refresh interval">
              ${[["1s",1000],["3s",3000],["5s",5000],["10s",10000],["off",0]].map(([l,v])=>`<button data-ms="${v}" class="${App.state.refreshMs===v?'active':''}">${l}</button>`).join("")}
            </div>
            <button class="btn ghost" id="themeBtn" title="Toggle theme">${icon(App.state.theme==="dark"?"sun":"moon")}</button>
            <button class="btn" id="refreshBtn" title="Refresh now">${icon("refresh")}</button>
          </header>
          <main class="content" id="view"></main>
        </div>
      </div>`;

    $$(".nav a").forEach((a) => a.addEventListener("click", () => navigate(a.dataset.route)));
    $("#themeBtn").addEventListener("click", () => {
      App.state.theme = App.state.theme === "dark" ? "light" : "dark";
      localStorage.setItem("cdui.theme", App.state.theme);
      renderLayout(); navigate(currentRoute, true);
    });
    $$("#refreshSeg button").forEach((b) => b.addEventListener("click", () => {
      App.state.refreshMs = parseInt(b.dataset.ms, 10);
      localStorage.setItem("cdui.refresh", App.state.refreshMs);
      $$("#refreshSeg button").forEach((x) => x.classList.toggle("active", x === b));
      navigate(currentRoute, true);
    }));
    $("#refreshBtn").addEventListener("click", () => navigate(currentRoute, true));

    // footer health poll (independent of page)
    setInterval(updateHealth, 4000); updateHealth();
  }

  async function updateHealth() {
    try {
      const h = await api("/api/health");
      const ok = h.coreDnsUp;
      const dot = $("#liveDot"), txt = $("#liveText"), foot = $("#footHealth");
      if (dot) { dot.className = "dot " + (ok ? "ok" : "err"); }
      if (txt) { txt.textContent = ok ? "CoreDNS healthy" : "CoreDNS down"; }
      if (foot) { foot.innerHTML = `<span class="dot ${ok?'ok':'err'}"></span> ${ok?'connected':'degraded'} · scrape ${h.scrapeInterval}s`; }
    } catch (e) {
      const dot = $("#liveDot"); if (dot) dot.className = "dot err";
      const txt = $("#liveText"); if (txt) txt.textContent = "API offline";
    }
  }

  /* ---------------- router ---------------- */
  let currentRoute = "overview";
  function navigate(route, keep) {
    if (!PAGE_BY_ID[route]) route = "overview";
    if (!keep) currentRoute = route;
    else currentRoute = route;
    location.hash = "#/" + route;
    clearTimers();
    $$(".nav a").forEach((a) => a.classList.toggle("active", a.dataset.route === route));
    const p = PAGE_BY_ID[route];
    $("#pgTitle").textContent = p.title;
    $("#pgSub").textContent = p.sub;
    const view = $("#view");
    view.innerHTML = "";
    try { PAGES[route](view); } catch (e) { view.innerHTML = `<div class="empty">Page error: ${esc(e.message)}</div>`; }
  }

  /* ---------------- shared render helpers ---------------- */
  function kpiCard(id, label, iconName, tone) {
    return `<div class="card kpi">
      <div class="kpi-top"><span class="kpi-ico ${tone||'blue'}">${icon(iconName)}</span><span class="kpi-label">${label}</span></div>
      <div class="kpi-value" id="${id}-v">—</div>
      <canvas class="chart spark" id="${id}-s"></canvas>
      <div class="kpi-foot"><span class="delta flat" id="${id}-d"></span><span class="muted" id="${id}-x"></span></div>
    </div>`;
  }
  function setKpi(id, value, sub, delta) {
    const v = $("#" + id + "-v"); if (v) v.innerHTML = value;
    const x = $("#" + id + "-x"); if (x) x.textContent = sub || "";
    const d = $("#" + id + "-d");
    if (d && delta != null) {
      const up = delta > 0, flat = Math.abs(delta) < 0.0001;
      d.className = "delta " + (flat ? "flat" : up ? "up" : "down");
      d.textContent = flat ? "" : (up ? "▲ " : "▼ ") + C.fmtNum(Math.abs(delta));
    }
  }
  function legend(items) {
    return `<div class="legend">${items.map((it) => `<span class="item"><span class="swatch" style="background:${it.color}"></span>${it.label}${it.value!=null?` <b>${it.value}</b>`:""}</span>`).join("")}</div>`;
  }

  /* ============================================================
     PAGES
     ============================================================ */
  const PAGES = {};

  /* ---- Overview ---- */
  PAGES.overview = function (view) {
    view.innerHTML = `
      <div class="grid cols-4" style="margin-bottom:16px">
        ${kpiCard("ov-qps","Queries / sec","activity")}
        ${kpiCard("ov-cache","Cache hit ratio","database")}
        ${kpiCard("ov-p99","p99 latency","timer")}
        ${kpiCard("ov-err","SERVFAIL / sec","shield")}
      </div>
      <div class="grid cols-4" style="margin-bottom:16px">
        ${miniStat("ov-pods","CoreDNS pods")}
        ${miniStat("ov-req","Total queries")}
        ${miniStat("ov-nx","NXDOMAIN /s")}
        ${miniStat("ov-fwd","Forward /s")}
      </div>
      <div class="grid cols-3" style="margin-bottom:16px">
        <div class="card" style="grid-column:span 2">
          <div class="card-head"><h3>${icon("activity")} Query rate</h3><span class="muted" id="ov-rate-leg"></span></div>
          <canvas class="chart h-240" id="ov-rate"></canvas>
        </div>
        <div class="card">
          <h3>Response codes</h3><p class="hint">Share of answer codes (lifetime)</p>
          <canvas class="chart h-200" id="ov-rcode"></canvas>
          <div id="ov-rcode-leg"></div>
        </div>
      </div>
      <div class="grid cols-2">
        <div class="card"><h3>${icon("database")} Cache hit ratio</h3><p class="hint">% of queries served from cache</p><canvas class="chart h-200" id="ov-cachets"></canvas></div>
        <div class="card"><h3>${icon("timer")} Average latency</h3><p class="hint">Mean response time per interval</p><canvas class="chart h-200" id="ov-latts"></canvas></div>
      </div>
      <div class="card" style="margin-top:16px" id="ov-health"></div>`;

    poll(async () => {
      const [ov, ts] = await Promise.all([api("/api/overview"), api("/api/timeseries?range=" + App.state.tsRange)]);
      const r = ov.rates || {}, lat = ov.latency || {}, cd = ov.coredns || {}, cl = ov.cluster || {};
      setKpi("ov-qps", C.fmtNum(r.qps || 0) + " <small>q/s</small>");
      setKpi("ov-cache", pct(r.cacheHitRatio != null ? r.cacheHitRatio : (ov.cache||{}).hitRatioLifetime || 0));
      setKpi("ov-p99", ms(lat.p99ms, 2));
      setKpi("ov-err", C.fmtNum(r.servfailQps || 0) + " <small>/s</small>");
      $("#ov-pods-v").textContent = (cd.healthyPods || 0) + " / " + (cd.desiredReplicas || 0);
      $("#ov-req-v").textContent = C.fmtNum((ov.totals||{}).requests || 0);
      $("#ov-nx-v").textContent = C.fmtNum(r.nxdomainQps || 0);
      $("#ov-fwd-v").textContent = C.fmtNum(r.forwardQps || 0);

      const S = ts.series || {};
      C.sparkline($("#ov-qps-s"), S.qps || [], P[0]);
      C.sparkline($("#ov-cache-s"), S.cacheHitPct || [], P[1]);
      C.sparkline($("#ov-p99-s"), S.avgLatencyMs || [], P[3]);
      C.sparkline($("#ov-err-s"), S.servfailQps || [], P[3]);

      C.timeseries($("#ov-rate"), { ts: ts.ts, area: true, series: [
        { name: "queries/s", color: P[0], values: S.qps || [] },
        { name: "forward/s", color: P[5], values: S.forwardQps || [] },
      ]});
      $("#ov-rate-leg").innerHTML = legend([{label:"queries/s",color:P[0]},{label:"forward/s",color:P[5]}]);

      C.timeseries($("#ov-cachets"), { ts: ts.ts, area: true, yFmt: (v)=>num(v,0)+"%", series: [{ name:"cache hit %", color: P[1], values: S.cacheHitPct || [] }]});
      C.timeseries($("#ov-latts"), { ts: ts.ts, area: true, yFmt: (v)=>num(v,2)+"ms", series: [{ name:"avg latency", color: P[3], values: S.avgLatencyMs || [] }]});

      const m = await api("/api/metrics").catch(()=>null);
      if (m) {
        const rc = rcodeItems(m.responsesByRcode);
        C.donut($("#ov-rcode"), rc, { centerLabel: "responses" });
        $("#ov-rcode-leg").innerHTML = legend(rc.map((i)=>({label:i.label,color:i.color,value:C.fmtNum(i.value)})));
      }
      $("#ov-health").innerHTML = healthStrip(ov);
    });
  };
  function miniStat(id, label) {
    return `<div class="card" style="padding:14px 16px"><div class="kpi-label">${label}</div><div style="font-size:22px;font-weight:700;margin-top:4px" id="${id}-v">—</div></div>`;
  }
  function healthStrip(ov) {
    const cd = ov.coredns || {}, cl = ov.cluster || {};
    const items = [
      ["CoreDNS version", cd.version || "—"],
      ["Replicas ready", (cd.readyReplicas||0) + " / " + (cd.desiredReplicas||0)],
      ["Restarts", cd.restarts || 0],
      ["Cluster services", C.fmtNum(cl.services||0)],
      ["Endpoints", C.fmtNum(cl.endpoints||0)],
      ["Collector uptime", ago(ov.collectorUptimeSec)],
      ["Scrape interval", (ov.scrapeIntervalSec||0)+"s"],
    ];
    return `<div class="row" style="gap:28px">${items.map(([k,v])=>`<div><div class="muted" style="font-size:11.5px">${k}</div><div style="font-weight:650;font-size:15px;margin-top:2px">${esc(String(v))}</div></div>`).join("")}</div>`;
  }
  function rcodeItems(byRcode) {
    const colors = { NOERROR: P[1], NXDOMAIN: P[2], SERVFAIL: P[3], REFUSED: P[7], FORMERR: P[6], NOTIMP: P[4] };
    return Object.entries(byRcode || {}).filter(([,v])=>v>0).map(([k,v]) => ({ label: k||"OTHER", value: v, color: colors[k] || P[8] }));
  }

  /* ---- Traffic ---- */
  PAGES.traffic = function (view) {
    view.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="card-head"><h3>${icon("activity")} Queries per second by response code</h3>${rangeSeg()}</div>
        <canvas class="chart h-280" id="tr-stack"></canvas>
        <div id="tr-stack-leg"></div>
      </div>
      <div class="grid cols-2" style="margin-bottom:16px">
        <div class="card"><h3>Query types</h3><p class="hint">Requests by DNS record type</p><canvas class="chart h-240" id="tr-types"></canvas></div>
        <div class="card"><h3>Top zones</h3><p class="hint">Requests by zone served</p><canvas class="chart h-240" id="tr-zones"></canvas></div>
      </div>
      <div class="grid cols-3">
        <div class="card"><h3>Response codes</h3><canvas class="chart h-200" id="tr-rcode"></canvas><div id="tr-rcode-leg"></div></div>
        <div class="card"><h3>Protocol</h3><p class="hint">UDP vs TCP</p><canvas class="chart h-200" id="tr-proto"></canvas><div id="tr-proto-leg"></div></div>
        <div class="card"><h3>Latency distribution</h3><p class="hint">Request duration histogram</p><canvas class="chart h-200" id="tr-hist"></canvas></div>
      </div>`;
    wireRangeSeg(view);
    poll(async () => {
      const [ts, m] = await Promise.all([api("/api/timeseries?range=" + App.state.tsRange), api("/api/metrics")]);
      const S = ts.series || {};
      C.timeseries($("#tr-stack"), { ts: ts.ts, stacked: true, series: [
        { name: "NOERROR", color: P[1], values: S.noerrorQps || [] },
        { name: "NXDOMAIN", color: P[2], values: S.nxdomainQps || [] },
        { name: "SERVFAIL", color: P[3], values: S.servfailQps || [] },
      ]});
      $("#tr-stack-leg").innerHTML = legend([{label:"NOERROR",color:P[1]},{label:"NXDOMAIN",color:P[2]},{label:"SERVFAIL",color:P[3]}]);
      C.barsH($("#tr-types"), mapItems(m.requestsByType), { top: 10 });
      C.barsH($("#tr-zones"), mapItems(m.requestsByZone), { top: 10, labelW: 130 });
      const rc = rcodeItems(m.responsesByRcode);
      C.donut($("#tr-rcode"), rc, { centerLabel: "responses" });
      $("#tr-rcode-leg").innerHTML = legend(rc.map((i)=>({label:i.label,color:i.color,value:C.fmtNum(i.value)})));
      const pr = mapItems(m.requestsByProto).map((i,idx)=>({label:i.label.toUpperCase(),value:i.value,color:idx?P[5]:P[0]}));
      C.donut($("#tr-proto"), pr, { centerLabel: "queries" });
      $("#tr-proto-leg").innerHTML = legend(pr.map((i)=>({label:i.label,color:i.color,value:C.fmtNum(i.value)})));
      C.histogram($("#tr-hist"), (m.histogram||{}).buckets || []);
    });
  };
  function mapItems(obj) { return Object.entries(obj || {}).map(([k, v]) => ({ label: k || "(none)", value: v })); }

  /* ---- Cache ---- */
  PAGES.cache = function (view) {
    view.innerHTML = `
      <div class="grid cols-4" style="margin-bottom:16px">
        ${miniStat("ca-ratio","Hit ratio (lifetime)")}
        ${miniStat("ca-entries","Cache entries")}
        ${miniStat("ca-hits","Cache hits")}
        ${miniStat("ca-miss","Cache misses")}
      </div>
      <div class="grid cols-2" style="margin-bottom:16px">
        <div class="card"><h3>Cache hit ratio over time</h3><canvas class="chart h-240" id="ca-ts"></canvas></div>
        <div class="card"><h3>Cache entries over time</h3><canvas class="chart h-240" id="ca-ent"></canvas></div>
      </div>
      <div class="grid cols-3">
        <div class="card"><h3>Hits vs misses</h3><canvas class="chart h-200" id="ca-donut"></canvas><div id="ca-donut-leg"></div></div>
        <div class="card" style="grid-column:span 2"><h3>What is this?</h3><p class="hint">CoreDNS caches positive and negative answers (TTL-bounded). A high hit ratio means most lookups never reach upstream resolvers — lower latency and far less load. The <span class="mono">cache</span> plugin governs this; tune its TTL in the Corefile.</p>
        <div class="row" style="margin-top:8px"><span class="pill info">cache plugin</span><span class="pill">denial + success pools</span></div></div>
      </div>`;
    poll(async () => {
      const [ts, m, ov] = await Promise.all([api("/api/timeseries?range="+App.state.tsRange), api("/api/metrics"), api("/api/overview")]);
      const S = ts.series || {}, cc = m.cache || {};
      $("#ca-ratio-v").textContent = pct((ov.cache||{}).hitRatioLifetime || 0);
      $("#ca-entries-v").textContent = C.fmtNum(cc.entries || 0);
      $("#ca-hits-v").textContent = C.fmtNum(cc.hits || 0);
      $("#ca-miss-v").textContent = C.fmtNum(cc.misses || 0);
      C.timeseries($("#ca-ts"), { ts: ts.ts, area: true, yFmt:(v)=>num(v,0)+"%", series:[{name:"hit %",color:P[1],values:S.cacheHitPct||[]}]});
      C.timeseries($("#ca-ent"), { ts: ts.ts, area: true, series:[{name:"entries",color:P[4],values:S.cacheEntries||[]}]});
      const items = [{label:"Hits",value:cc.hits||0,color:P[1]},{label:"Misses",value:cc.misses||0,color:P[3]}];
      C.donut($("#ca-donut"), items, { centerLabel: "lookups" });
      $("#ca-donut-leg").innerHTML = legend(items.map((i)=>({label:i.label,color:i.color,value:C.fmtNum(i.value)})));
    });
  };

  /* ---- Forwarders ---- */
  PAGES.forwarders = function (view) {
    view.innerHTML = `
      <div class="card" style="margin-bottom:16px"><div class="card-head"><h3>${icon("forward")} Forward rate</h3>${rangeSeg()}</div><canvas class="chart h-200" id="fw-ts"></canvas></div>
      <div class="card"><div class="card-head"><h3>Upstream resolvers</h3><span class="muted">from the <span class="mono">forward</span> / <span class="mono">proxy</span> plugin</span></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Upstream</th><th>Requests</th><th>Avg latency</th><th>Health-check failures</th><th>Response codes</th><th>Status</th></tr></thead><tbody id="fw-rows"></tbody></table></div>
      </div>`;
    wireRangeSeg(view);
    poll(async () => {
      const [ts, m] = await Promise.all([api("/api/timeseries?range="+App.state.tsRange), api("/api/metrics")]);
      C.timeseries($("#fw-ts"), { ts: ts.ts, area: true, series:[{name:"forward/s",color:P[5],values:(ts.series||{}).forwardQps||[]}]});
      const ups = Object.values((m.forward||{}).upstreams || {});
      if (!ups.length) { $("#fw-rows").innerHTML = `<tr><td colspan="6" class="empty">No forwarders active yet (no upstream traffic observed).</td></tr>`; return; }
      $("#fw-rows").innerHTML = ups.map((u) => {
        const rc = Object.entries(u.byRcode||{}).filter(([,v])=>v>0).map(([k,v])=>`<span class="pill ${k==='NOERROR'?'ok':k==='SERVFAIL'?'err':''}">${esc(k)} ${C.fmtNum(v)}</span>`).join(" ") || "—";
        return `<tr><td class="mono">${esc(u.to)}</td><td class="tabnums">${C.fmtNum(u.requests)}</td><td class="tabnums">${ms(u.avgMs,2)}</td><td class="tabnums">${C.fmtNum(u.failures)}</td><td>${rc}</td><td>${u.healthy?'<span class="pill ok">healthy</span>':'<span class="pill err">unhealthy</span>'}</td></tr>`;
      }).join("");
    });
  };

  /* ---- Latency ---- */
  PAGES.latency = function (view) {
    view.innerHTML = `
      <div class="grid cols-3" style="margin-bottom:16px">
        ${miniStat("la-p50","p50 (median)")}${miniStat("la-p90","p90")}${miniStat("la-p99","p99")}
      </div>
      <div class="grid cols-2">
        <div class="card"><h3>Request duration histogram</h3><p class="hint">Distribution of response times across all queries</p><canvas class="chart h-280" id="la-hist"></canvas></div>
        <div class="card"><div class="card-head"><h3>Average latency over time</h3>${rangeSeg()}</div><canvas class="chart h-280" id="la-ts"></canvas></div>
      </div>`;
    wireRangeSeg(view);
    poll(async () => {
      const [ts, m] = await Promise.all([api("/api/timeseries?range="+App.state.tsRange), api("/api/metrics")]);
      const h = m.histogram || {};
      $("#la-p50-v").textContent = ms((h.p50||0)*1000,2);
      $("#la-p90-v").textContent = ms((h.p90||0)*1000,2);
      $("#la-p99-v").textContent = ms((h.p99||0)*1000,2);
      C.histogram($("#la-hist"), h.buckets || []);
      C.timeseries($("#la-ts"), { ts: ts.ts, area: true, yFmt:(v)=>num(v,2)+"ms", series:[{name:"avg latency",color:P[3],values:(ts.series||{}).avgLatencyMs||[]}]});
    });
  };

  /* ---- Query Tool ---- */
  let qHistory = [];
  PAGES.query = function (view) {
    view.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="row" style="align-items:flex-end;gap:12px">
          <label class="field" style="flex:1;min-width:240px"><span>Name to resolve</span><input id="q-name" placeholder="kubernetes.default.svc.cluster.local" value="kubernetes.default.svc.cluster.local"/></label>
          <label class="field"><span>Type</span><select id="q-type"></select></label>
          <label class="field" style="min-width:170px"><span>DNS server</span><input id="q-server" value="10.96.0.10:53" title="kube-dns ClusterIP"/></label>
          <label class="field"><span>Protocol</span><select id="q-proto"><option value="udp">UDP</option><option value="tcp">TCP</option></select></label>
          <button class="btn primary" id="q-run">${icon("play")} Resolve</button>
        </div>
        <div class="row" style="margin-top:10px;gap:6px"><span class="muted" style="font-size:12px">Presets:</span><span id="q-presets" class="snippets"></span></div>
      </div>
      <div class="grid cols-3">
        <div class="card" style="grid-column:span 2" id="q-result"><div class="empty">Run a query to see the answer.</div></div>
        <div class="card"><h3>Recent queries</h3><div id="q-hist" class="stack" style="gap:6px;margin-top:8px"></div></div>
      </div>`;
    api("/api/querytypes").then((d) => {
      $("#q-type").innerHTML = (d.types||["A"]).map((t)=>`<option ${t==="A"?"selected":""}>${t}</option>`).join("");
      $("#q-presets").innerHTML = (d.presets||[]).map((p)=>`<span class="chip" data-p="${esc(p)}">${esc(p)}</span>`).join("");
      $$("#q-presets .chip").forEach((c)=>c.addEventListener("click",()=>{$("#q-name").value=c.dataset.p; runQuery();}));
    });
    const runQuery = async () => {
      const body = { name: $("#q-name").value.trim(), type: $("#q-type").value, server: $("#q-server").value.trim(), proto: $("#q-proto").value };
      if (!body.name) { toast("Enter a name to resolve", "err"); return; }
      $("#q-result").innerHTML = `<div class="empty">Resolving ${esc(body.name)}…</div>`;
      try {
        const r = await api("/api/query", { method: "POST", body: JSON.stringify(body) });
        $("#q-result").innerHTML = renderQueryResult(r);
        qHistory.unshift({ q: body, r }); qHistory = qHistory.slice(0, 12); renderQHist();
      } catch (e) { $("#q-result").innerHTML = `<div class="empty">Error: ${esc(e.message)}</div>`; }
    };
    const renderQHist = () => {
      $("#q-hist").innerHTML = qHistory.length ? qHistory.map((h, i) => {
        const ok = h.r.rcode === "NOERROR";
        return `<div class="row between" style="padding:8px 10px;border:1px solid var(--border-soft);border-radius:8px;cursor:pointer" data-i="${i}">
          <span class="mono" style="font-size:12px">${esc(h.q.type)} ${esc(clip(h.q.name,26))}</span>
          <span class="pill ${ok?'ok':'err'}">${esc(h.r.rcode||'ERR')}</span></div>`;
      }).join("") : `<div class="muted" style="font-size:12px">No queries yet.</div>`;
      $$("#q-hist [data-i]").forEach((row)=>row.addEventListener("click",()=>{
        const h = qHistory[+row.dataset.i]; $("#q-name").value=h.q.name; $("#q-type").value=h.q.type; $("#q-server").value=h.q.server; $("#q-proto").value=h.q.proto; runQuery();
      }));
    };
    $("#q-run").addEventListener("click", runQuery);
    $("#q-name").addEventListener("keydown", (e)=>{ if(e.key==="Enter") runQuery(); });
    renderQHist();
  };
  function clip(s,n){ s=String(s||""); return s.length>n?s.slice(0,n-1)+"…":s; }
  function renderQueryResult(r) {
    if (r.error) return `<div class="empty">Query failed: ${esc(r.error)}</div>`;
    const ok = r.rcode === "NOERROR";
    const recTable = (recs, title) => !recs || !recs.length ? "" : `
      <h3 style="margin-top:14px">${title} <span class="muted" style="font-weight:400">(${recs.length})</span></h3>
      <div class="tbl-wrap" style="max-height:none"><table class="tbl"><thead><tr><th>Name</th><th>TTL</th><th>Type</th><th>Data</th></tr></thead>
      <tbody>${recs.map((x)=>`<tr><td class="mono">${esc(x.name)}</td><td class="tabnums">${x.ttl}</td><td><span class="pill info">${esc(x.type)}</span></td><td class="mono">${esc(x.data)}</td></tr>`).join("")}</tbody></table></div>`;
    return `
      <div class="row between" style="margin-bottom:10px">
        <div class="row"><span class="pill ${ok?'ok':'err'}">${esc(r.rcode)}</span>
          ${(r.flags||[]).map((f)=>`<span class="pill">${esc(f)}</span>`).join("")}
          <span class="muted mono" style="font-size:12px">${esc(r.question)} ${esc(r.qtype)}</span></div>
        <div class="row"><span class="pill purple">${ms(r.timeMs,2)}</span><span class="pill">${r.msgSize} bytes</span><span class="pill">@${esc(r.server)} ${esc(r.proto)}</span></div>
      </div>
      ${recTable(r.answer, "Answer")}
      ${recTable(r.authority, "Authority")}
      ${recTable(r.additional, "Additional")}
      <details style="margin-top:14px"><summary class="muted" style="cursor:pointer;font-size:12px">Raw response</summary><pre class="out" style="margin-top:8px">${esc(r.raw||"")}</pre></details>`;
  }

  /* ---- Corefile editor ---- */
  const SNIPPETS = {
    "log": "    log",
    "errors": "    errors",
    "cache": "    cache 30",
    "forward 1.1.1.1": "    forward . 1.1.1.1 8.8.8.8 {\n       max_concurrent 1000\n    }",
    "rewrite": "    rewrite name example.com example.default.svc.cluster.local",
    "hosts": "    hosts {\n       10.0.0.10 custom.internal\n       fallthrough\n    }",
    "template NXDOMAIN": "    template ANY ANY blocked.example {\n       rcode NXDOMAIN\n    }",
    "ready": "    ready",
    "prometheus": "    prometheus :9153",
    "loadbalance": "    loadbalance",
  };
  PAGES.corefile = function (view) {
    view.innerHTML = `
      <div class="grid cols-3">
        <div class="card" style="grid-column:span 2;padding:0;overflow:hidden">
          <div class="toolbar">
            <button class="btn sm primary" id="cf-save">${icon("save")} Save</button>
            <button class="btn sm" id="cf-validate">${icon("check")} Validate</button>
            <button class="btn sm" id="cf-revert">${icon("refresh")} Revert</button>
            <button class="btn sm" id="cf-restart">${icon("rotate")} Restart CoreDNS</button>
            <button class="btn sm ghost" id="cf-download">${icon("download")} Download</button>
            <span class="spacer" style="flex:1"></span>
            <span id="cf-reload" class="pill"></span>
          </div>
          <div class="toolbar" style="border-top:none">
            <span class="muted" style="font-size:11.5px">Insert:</span>
            <div class="snippets">${Object.keys(SNIPPETS).map((k)=>`<span class="chip" data-snip="${esc(k)}">+ ${esc(k)}</span>`).join("")}</div>
          </div>
          <textarea class="code" id="cf-text" spellcheck="false"></textarea>
          <div class="row between" style="padding:10px 12px;border-top:1px solid var(--border)"><span id="cf-status" class="muted" style="font-size:12px"></span><span class="muted" style="font-size:11.5px">CoreDNS Caddyfile syntax</span></div>
        </div>
        <div class="card">
          <h3>${icon("rotate")} Revision history</h3><p class="hint">Every save is versioned (kept: last 20). Roll back any time.</p>
          <div id="cf-hist" class="stack" style="gap:8px"></div>
        </div>
      </div>`;
    const loadCorefile = async () => {
      const d = await api("/api/corefile");
      $("#cf-text").value = d.corefile || "";
      $("#cf-reload").className = "pill " + (d.autoReload ? "ok" : "warn");
      $("#cf-reload").textContent = d.autoReload ? "auto-reload on" : "manual reload";
      $("#cf-status").textContent = "Loaded (resourceVersion " + (d.resourceVersion||"?") + ")";
    };
    const loadHistory = async () => {
      const h = await api("/api/corefile/history").catch(()=>[]);
      $("#cf-hist").innerHTML = (h && h.length) ? h.map((e)=>`
        <div style="border:1px solid var(--border-soft);border-radius:8px;padding:10px">
          <div class="row between"><b style="font-size:12.5px">${esc(fmtDate(e.ts))}</b><span class="pill">${e.size} B</span></div>
          <div class="muted" style="font-size:11.5px;margin:3px 0 8px">${esc(e.author||'ui')}${e.note?' · '+esc(e.note):''}</div>
          <div class="row"><button class="btn sm" data-view="${esc(e.id)}">View</button><button class="btn sm" data-roll="${esc(e.id)}">${icon("rotate")} Rollback</button></div>
        </div>`).join("") : `<div class="muted" style="font-size:12px">No revisions yet.</div>`;
      $$("#cf-hist [data-roll]").forEach((b)=>b.addEventListener("click", async ()=>{
        if (!confirm("Roll back the live Corefile to this revision?")) return;
        try { await api("/api/corefile/rollback",{method:"POST",body:JSON.stringify({id:b.dataset.roll})}); toast("Rolled back","ok"); await loadCorefile(); await loadHistory(); }
        catch(e){ toast(e.message,"err"); }
      }));
      $$("#cf-hist [data-view]").forEach((b)=>b.addEventListener("click", async ()=>{
        const d = await api("/api/corefile/history?id="+encodeURIComponent(b.dataset.view));
        $("#cf-text").value = d.corefile; $("#cf-status").textContent = "Viewing revision "+b.dataset.view+" (not saved)";
      }));
    };
    $("#cf-save").addEventListener("click", async () => {
      try {
        await api("/api/corefile", { method:"PUT", body: JSON.stringify({ corefile: $("#cf-text").value, createBackup: true, note: "edited via UI" }) });
        toast("Corefile saved — CoreDNS will reload","ok","Saved"); await loadHistory(); await loadCorefile();
      } catch(e){ toast(e.message,"err","Save failed"); }
    });
    $("#cf-validate").addEventListener("click", async () => {
      const d = await api("/api/corefile/validate", { method:"POST", body: JSON.stringify({ corefile: $("#cf-text").value }) });
      if (d.valid) { $("#cf-status").textContent = "✓ Valid Corefile"; toast("Corefile is valid","ok"); }
      else { $("#cf-status").textContent = "✗ " + d.error; toast(d.error,"err","Invalid"); }
    });
    $("#cf-revert").addEventListener("click", loadCorefile);
    $("#cf-restart").addEventListener("click", async () => {
      if (!confirm("Restart all CoreDNS pods (rolling)?")) return;
      try { await api("/api/restart",{method:"POST"}); toast("Rollout restart triggered","ok"); } catch(e){ toast(e.message,"err"); }
    });
    $("#cf-download").addEventListener("click", () => {
      const blob = new Blob([$("#cf-text").value], { type:"text/plain" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "Corefile"; a.click();
    });
    $$("[data-snip]").forEach((c)=>c.addEventListener("click",()=>{
      const t = $("#cf-text"); const ins = "\n" + SNIPPETS[c.dataset.snip] + "\n";
      const p = t.selectionStart || t.value.length; t.value = t.value.slice(0,p) + ins + t.value.slice(p); t.focus();
    }));
    loadCorefile(); loadHistory();
  };
  function fmtDate(s){ try{ const d=new Date(s); return d.toLocaleString(); }catch(e){ return s; } }

  /* ---- Zones & Plugins ---- */
  const PLUGIN_DOCS = {
    errors:"Logs errors to standard output.", health:"Enables an HTTP /health endpoint for liveness.",
    ready:"Reports readiness on :8181 once all plugins are ready.", kubernetes:"Serves cluster DNS for Kubernetes Services and Pods.",
    prometheus:"Exposes CoreDNS metrics in Prometheus format.", forward:"Forwards queries to upstream resolvers (proxy).",
    cache:"Caches DNS responses (positive & negative) by TTL.", loop:"Detects and prevents simple forwarding loops.",
    reload:"Hot-reloads the Corefile on change — no restart needed.", loadbalance:"Shuffles A/AAAA records for round-robin balancing.",
    hosts:"Serves records from an inline hosts file.", file:"Serves a zone from an RFC 1035 master file.",
    etcd:"Reads zone data from an etcd backend.", rewrite:"Rewrites queries (name, type, class) before processing.",
    template:"Synthesises responses from a Go template.", log:"Logs every query (access log).", bind:"Binds the server to specific interfaces/IPs.",
    autopath:"Optimises pod search-path resolution to cut round-trips.", acl:"Allow/deny queries by source IP.",
    any:"Blocks ANY queries (returns HINFO).", whoami:"Returns the client's IP/port (debug).",
    secondary:"Acts as a secondary (zone transfer) server.", dnssec:"Signs responses on the fly (online DNSSEC).",
    nsid:"Adds an NSID EDNS0 option identifying the server.", chaos:"Answers CH TXT version.bind queries.",
  };
  PAGES.zones = function (view) {
    view.innerHTML = `<div id="zo-wrap" class="stack"></div>`;
    poll(async () => {
      const d = await api("/api/zones");
      const blocks = d.blocks || [];
      $("#zo-wrap").innerHTML = blocks.length ? blocks.map((b)=>`
        <div class="zone-block">
          <div class="zone-head">${icon("layers")}<span class="zname">${(b.zones||[]).map(esc).join(" ")||"(default)"}</span><span class="pill info">${(b.plugins||[]).length} plugins</span></div>
          <div class="plugin-list">
            ${(b.plugins||[]).map((p)=>`<div class="plugin">
              <span class="pname">${esc(p.name)}</span>
              <div style="flex:1">${p.args?`<div class="pargs">${esc(p.args)}</div>`:""}
                <div class="pdesc">${esc(PLUGIN_DOCS[p.name]||"CoreDNS plugin.")}</div>
                ${(p.body&&p.body.length)?`<pre class="out" style="margin-top:8px;max-height:160px">${esc(p.body.join("\n"))}</pre>`:""}
              </div></div>`).join("")}
          </div>
        </div>`).join("") : `<div class="empty">No server blocks parsed.</div>`;
    }, Math.max(App.state.refreshMs, 8000));
  };

  /* ---- Pods & Scaling ---- */
  PAGES.pods = function (view) {
    view.innerHTML = `
      <div class="grid cols-3" style="margin-bottom:16px">
        <div class="card"><h3>${icon("box")} Deployment</h3>
          <div class="row between" style="margin-top:8px"><span class="muted">Replicas</span><div class="row">
            <button class="btn sm" id="pd-dec">${icon("minus")}</button>
            <b id="pd-rep" style="font-size:20px;min-width:28px;text-align:center">—</b>
            <button class="btn sm" id="pd-inc">${icon("plus")}</button>
          </div></div>
          <div class="row between" style="margin-top:10px"><span class="muted">Ready / Available</span><span id="pd-ready" class="tabnums">—</span></div>
          <hr class="sep"><button class="btn danger" id="pd-restart" style="width:100%">${icon("rotate")} Rolling restart</button>
        </div>
        <div class="card" style="grid-column:span 2"><h3>Aggregate load</h3>
          <div class="grid cols-3" style="margin-top:6px">
            ${miniStat("pd-qps","Queries / sec")}${miniStat("pd-mem","Memory (sum)")}${miniStat("pd-gor","Goroutines")}
          </div>
        </div>
      </div>
      <div class="card"><h3>CoreDNS pods</h3>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Pod</th><th>Node</th><th>Pod IP</th><th>Ready</th><th>Restarts</th><th>Age</th><th>Queries</th><th>Memory</th><th>Version</th></tr></thead><tbody id="pd-rows"></tbody></table></div>
      </div>`;
    const scale = async (delta, abs) => {
      const cur = parseInt($("#pd-rep").textContent, 10) || 0;
      const target = abs != null ? abs : cur + delta;
      if (target < 0) return;
      try { await api("/api/scale",{method:"POST",body:JSON.stringify({replicas:target})}); toast("Scaled to "+target,"ok"); } catch(e){ toast(e.message,"err"); }
    };
    $("#pd-inc").addEventListener("click",()=>scale(1));
    $("#pd-dec").addEventListener("click",()=>scale(-1));
    $("#pd-restart").addEventListener("click", async ()=>{ if(!confirm("Rolling restart of CoreDNS?"))return; try{ await api("/api/restart",{method:"POST"}); toast("Restart triggered","ok"); }catch(e){ toast(e.message,"err"); }});
    poll(async () => {
      const [ov, pods, m] = await Promise.all([api("/api/overview"), api("/api/pods"), api("/api/metrics").catch(()=>({pods:[]}))]);
      const cd = ov.coredns||{};
      $("#pd-rep").textContent = cd.desiredReplicas||0;
      $("#pd-ready").textContent = (cd.readyReplicas||0)+" / "+(cd.availableReplicas||0);
      const agg = (m.pods||[]).reduce((a,p)=>{a.mem+=(p.metrics.memBytes||0);a.gor+=(p.metrics.goroutines||0);return a;},{mem:0,gor:0});
      $("#pd-qps-v").textContent = C.fmtNum((ov.rates||{}).qps||0);
      $("#pd-mem-v").textContent = C.fmtBytes(agg.mem);
      $("#pd-gor-v").textContent = C.fmtNum(agg.gor);
      const pm = {}; (m.pods||[]).forEach((p)=>pm[p.name]=p.metrics);
      $("#pd-rows").innerHTML = (pods||[]).map((p)=>{
        const met = pm[p.name]||{};
        return `<tr><td class="mono">${esc(p.name)}</td><td>${esc(p.node)}</td><td class="mono">${esc(p.ip)}</td>
        <td>${p.ready?'<span class="pill ok">Ready</span>':'<span class="pill warn">NotReady</span>'}</td>
        <td class="tabnums">${p.restarts}</td><td>${ago(p.ageSec)}</td>
        <td class="tabnums">${C.fmtNum(met.requestsTotal||0)}</td><td class="tabnums">${C.fmtBytes(met.memBytes||0)}</td>
        <td><span class="pill">${esc(met.version||p.image.split(':').pop()||'?')}</span></td></tr>`;
      }).join("") || `<tr><td colspan="9" class="empty">No CoreDNS pods found.</td></tr>`;
    });
  };

  /* ---- Logs ---- */
  PAGES.logs = function (view) {
    view.innerHTML = `
      <div class="card" style="margin-bottom:14px"><div class="row">
        <label class="field"><span>Pod</span><select id="lg-pod"></select></label>
        <label class="field"><span>Tail lines</span><select id="lg-tail"><option>100</option><option selected>200</option><option>500</option><option>1000</option></select></label>
        <label class="field"><span>Auto-refresh</span><div class="seg"><button id="lg-auto-on" class="active">On</button><button id="lg-auto-off">Off</button></div></label>
        <button class="btn" id="lg-fetch" style="align-self:flex-end">${icon("refresh")} Fetch</button>
      </div></div>
      <div class="card"><pre class="out logs" id="lg-out">Select a pod…</pre></div>`;
    let auto = true;
    const loadPods = async () => {
      const pods = await api("/api/pods");
      $("#lg-pod").innerHTML = (pods||[]).map((p)=>`<option>${esc(p.name)}</option>`).join("") || `<option>(none)</option>`;
    };
    const fetchLogs = async () => {
      const pod = $("#lg-pod").value; if (!pod || pod==="(none)") return;
      try {
        const d = await api("/api/pods/logs?pod="+encodeURIComponent(pod)+"&tail="+$("#lg-tail").value);
        $("#lg-out").innerHTML = colorizeLogs(d.logs||"(empty)");
        const o = $("#lg-out"); o.scrollTop = o.scrollHeight;
      } catch(e){ $("#lg-out").textContent = "Error: "+e.message; }
    };
    $("#lg-fetch").addEventListener("click", fetchLogs);
    $("#lg-pod").addEventListener("change", fetchLogs);
    $("#lg-tail").addEventListener("change", fetchLogs);
    $("#lg-auto-on").addEventListener("click",()=>{auto=true;$("#lg-auto-on").classList.add("active");$("#lg-auto-off").classList.remove("active");});
    $("#lg-auto-off").addEventListener("click",()=>{auto=false;$("#lg-auto-off").classList.add("active");$("#lg-auto-on").classList.remove("active");});
    loadPods().then(fetchLogs);
    poll(async () => { if (auto) await fetchLogs(); }, Math.max(App.state.refreshMs, 3000));
  };
  function colorizeLogs(s) {
    return esc(s).split("\n").map((l)=>{
      if (/\[ERROR\]|error|SERVFAIL|panic/i.test(l)) return `<span style="color:var(--err)">${l}</span>`;
      if (/\[WARNING\]|\[WARN\]/i.test(l)) return `<span style="color:var(--warn)">${l}</span>`;
      if (/\[INFO\]/i.test(l)) return `<span style="color:var(--muted)">${l}</span>`;
      return l;
    }).join("\n");
  }

  /* ---- Events ---- */
  PAGES.events = function (view) {
    view.innerHTML = `<div class="card"><div class="card-head"><h3>${icon("bell")} kube-system events</h3><span class="muted" id="ev-count"></span></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Type</th><th>Reason</th><th>Object</th><th>Message</th><th>Count</th><th>Age</th></tr></thead><tbody id="ev-rows"></tbody></table></div></div>`;
    poll(async () => {
      const ev = await api("/api/events");
      $("#ev-count").textContent = (ev||[]).length + " events";
      $("#ev-rows").innerHTML = (ev||[]).map((e)=>`<tr>
        <td><span class="pill ${e.type==='Warning'?'warn':'ok'}">${esc(e.type)}</span></td>
        <td class="nowrap">${esc(e.reason)}</td><td class="mono nowrap">${esc(e.object)}</td>
        <td>${esc(e.message)}</td><td class="tabnums">${e.count}</td><td class="nowrap">${ago(e.ageSec)}</td></tr>`).join("")
        || `<tr><td colspan="6" class="empty">No events.</td></tr>`;
    }, Math.max(App.state.refreshMs, 5000));
  };

  /* ---- Cluster ---- */
  PAGES.cluster = function (view) {
    view.innerHTML = `
      <div class="grid cols-4" style="margin-bottom:16px">
        ${miniStat("cl-ver","Kubernetes")}${miniStat("cl-nodes","Nodes ready")}${miniStat("cl-ns","Namespaces")}${miniStat("cl-pods","Pods running")}
      </div>
      <div class="grid cols-2" style="margin-bottom:16px">
        ${bigStat("cl-svc","Services","Every Service is a DNS name CoreDNS must resolve")}
        ${bigStat("cl-ep","Endpoints","Backends behind Services — the real DNS fan-out")}
      </div>
      <div class="card"><h3>${icon("globe")} Why this matters for CoreDNS</h3>
        <p class="hint">In a large cluster, every Service and Pod is an A/AAAA/SRV name CoreDNS answers — often thousands of QPS. The <span class="mono">kubernetes</span> plugin watches the API for these objects; more Services & Endpoints mean a larger in-memory zone and more cache pressure. Use <b>Traffic</b> and <b>Cache</b> to keep latency low at scale.</p>
      </div>`;
    poll(async () => {
      const c = await api("/api/cluster");
      $("#cl-ver-v").textContent = c.k8sVersion || "—";
      $("#cl-nodes-v").textContent = (c.nodesReady||0)+" / "+(c.nodes||0);
      $("#cl-ns-v").textContent = C.fmtNum(c.namespaces||0);
      $("#cl-pods-v").textContent = C.fmtNum(c.podsRunning||0)+" / "+C.fmtNum(c.pods||0);
      $("#cl-svc-v").textContent = C.fmtNum(c.services||0);
      $("#cl-ep-v").textContent = C.fmtNum(c.endpoints||0);
    }, Math.max(App.state.refreshMs, 8000));
  };
  function bigStat(id,label,hint){ return `<div class="card"><div class="kpi-label">${label}</div><div style="font-size:40px;font-weight:750;letter-spacing:-.02em;margin:6px 0" id="${id}-v">—</div><p class="hint" style="margin:0">${hint}</p></div>`; }

  /* ---- Settings ---- */
  PAGES.settings = function (view) {
    view.innerHTML = `
      <div class="grid cols-2">
        <div class="card"><h3>${icon("settings")} Appearance & refresh</h3>
          <label class="field" style="margin-top:10px"><span>Theme</span>
            <div class="seg" id="st-theme"><button data-t="dark" class="${App.state.theme==='dark'?'active':''}">Dark</button><button data-t="light" class="${App.state.theme==='light'?'active':''}">Light</button></div></label>
          <label class="field" style="margin-top:14px"><span>Auto-refresh interval</span>
            <select id="st-refresh">${[["1 second",1000],["3 seconds",3000],["5 seconds",5000],["10 seconds",10000],["Off",0]].map(([l,v])=>`<option value="${v}" ${App.state.refreshMs===v?'selected':''}>${l}</option>`).join("")}</select></label>
          <label class="field" style="margin-top:14px"><span>Chart time range</span>
            <select id="st-range">${[["5 minutes","5m"],["15 minutes","15m"],["30 minutes","30m"],["1 hour","1h"],["2 hours","2h"]].map(([l,v])=>`<option value="${v}" ${App.state.tsRange===v?'selected':''}>${l}</option>`).join("")}</select></label>
        </div>
        <div class="card"><h3>${icon("shield")} About & status</h3>
          <div id="st-health" class="stack" style="gap:8px;margin-top:8px"></div>
          <hr class="sep">
          <p class="hint" style="margin:0">coredns-ui — a self-contained observability & management console for CoreDNS on Kubernetes. Metrics are scraped directly from CoreDNS <span class="mono">:9153</span> and kept in memory (no external Prometheus required). Corefile edits are versioned in a ConfigMap.</p>
        </div>
      </div>`;
    $$("#st-theme button").forEach((b)=>b.addEventListener("click",()=>{App.state.theme=b.dataset.t;localStorage.setItem("cdui.theme",App.state.theme);renderLayout();navigate("settings",true);}));
    $("#st-refresh").addEventListener("change",(e)=>{App.state.refreshMs=parseInt(e.target.value,10);localStorage.setItem("cdui.refresh",App.state.refreshMs);renderLayout();navigate("settings",true);});
    $("#st-range").addEventListener("change",(e)=>{App.state.tsRange=e.target.value;localStorage.setItem("cdui.range",App.state.tsRange);toast("Range set to "+App.state.tsRange,"ok");});
    poll(async () => {
      const h = await api("/api/health");
      $("#st-health").innerHTML = [
        ["API server", h.ok?'<span class="pill ok">online</span>':'<span class="pill err">offline</span>'],
        ["Metrics collector", h.collectorUp?'<span class="pill ok">running</span>':'<span class="pill warn">starting</span>'],
        ["CoreDNS", h.coreDnsUp?'<span class="pill ok">healthy</span>':'<span class="pill err">down</span>'],
        ["Scrape interval", `<span class="pill">${h.scrapeInterval}s</span>`],
        ["Backend uptime", `<span class="pill">${ago(h.uptimeSeconds)}</span>`],
      ].map(([k,v])=>`<div class="row between"><span class="muted">${k}</span>${v}</div>`).join("");
    }, 5000);
  };

  /* ---- range segment helper ---- */
  function rangeSeg() {
    return `<div class="seg rangeseg">${[["5m","5m"],["15m","15m"],["30m","30m"],["1h","1h"]].map(([l,v])=>`<button data-range="${v}" class="${App.state.tsRange===v?'active':''}">${l}</button>`).join("")}</div>`;
  }
  function wireRangeSeg(view) {
    $$(".rangeseg button", view).forEach((b)=>b.addEventListener("click",()=>{
      App.state.tsRange=b.dataset.range; localStorage.setItem("cdui.range",App.state.tsRange);
      $$(".rangeseg button",view).forEach((x)=>x.classList.toggle("active",x.dataset.range===App.state.tsRange));
    }));
  }

  /* ---------------- boot ---------------- */
  function boot() {
    renderLayout();
    const fromHash = (location.hash || "").replace("#/", "");
    navigate(PAGE_BY_ID[fromHash] ? fromHash : "overview");
    window.addEventListener("hashchange", () => {
      const r = (location.hash || "").replace("#/", "");
      if (r && r !== currentRoute && PAGE_BY_ID[r]) navigate(r);
    });
    window.addEventListener("resize", () => { /* charts redraw on next poll tick */ });
  }
  boot();
})();
