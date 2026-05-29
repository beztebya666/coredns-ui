/* charts.js — dependency-free canvas charts for coredns-ui.
   No WebGL, no blur, no external libs. Crisp on HiDPI, fast, with hover tooltips. */
(function () {
  "use strict";

  const PALETTE = ["#4f8cff", "#36d399", "#fbbf24", "#f87171", "#a78bfa",
                   "#22d3ee", "#fb923c", "#f472b6", "#94a3b8", "#84cc16"];

  let tip = null;
  function tooltip() {
    if (!tip) {
      tip = document.createElement("div");
      tip.className = "chart-tip";
      tip.style.display = "none";
      document.body.appendChild(tip);
    }
    return tip;
  }
  function showTip(x, y, html) {
    const t = tooltip();
    t.innerHTML = html;
    t.style.display = "block";
    let left = x + 14, top = y + 14;
    const r = t.getBoundingClientRect();
    if (left + r.width > window.innerWidth - 8) left = x - r.width - 14;
    if (top + r.height > window.innerHeight - 8) top = y - r.height - 14;
    t.style.left = left + "px";
    t.style.top = top + "px";
  }
  function hideTip() { if (tip) tip.style.display = "none"; }

  function css(name, fallback) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }

  function setup(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || canvas.parentElement.clientWidth || 600;
    const h = canvas.clientHeight || 200;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function fmtNum(n) {
    if (n === null || n === undefined || isNaN(n)) return "0";
    const a = Math.abs(n);
    if (a >= 1e9) return (n / 1e9).toFixed(2) + "B";
    if (a >= 1e6) return (n / 1e6).toFixed(2) + "M";
    if (a >= 1e3) return (n / 1e3).toFixed(1) + "k";
    if (a >= 100) return n.toFixed(0);
    if (a >= 1) return n.toFixed(1);
    if (a === 0) return "0";
    return n.toFixed(2);
  }
  function fmtBytes(n) {
    if (!n) return "0 B";
    const u = ["B", "KB", "MB", "GB", "TB"];
    let i = 0; let v = n;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return v.toFixed(1) + " " + u[i];
  }
  function fmtTime(ms) {
    const d = new Date(ms);
    const p = (x) => String(x).padStart(2, "0");
    return p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
  }
  function niceMax(v) {
    if (v <= 0) return 1;
    const exp = Math.floor(Math.log10(v));
    const base = Math.pow(10, exp);
    const f = v / base;
    let nf;
    if (f <= 1) nf = 1; else if (f <= 2) nf = 2; else if (f <= 5) nf = 5; else nf = 10;
    return nf * base;
  }

  /* Time-series line / stacked-area chart.
     model = { ts:[ms...], series:[{name,color,values:[...]}], stacked:bool,
               yFmt:fn, area:bool } */
  function timeseries(canvas, model) {
    canvas._model = model;
    if (!canvas._bound) {
      canvas.addEventListener("mousemove", (e) => onMove(canvas, e));
      canvas.addEventListener("mouseleave", () => { hideTip(); render(canvas); });
      canvas._bound = true;
    }
    render(canvas);
  }

  function render(canvas, hoverIdx) {
    const model = canvas._model;
    if (!model) return;
    const { ctx, w, h } = setup(canvas);
    const padL = 48, padR = 12, padT = 10, padB = 22;
    const plotW = w - padL - padR, plotH = h - padT - padB;
    const ts = model.ts || [];
    const series = model.series || [];
    const yFmt = model.yFmt || fmtNum;

    const grid = css("--border", "#232e40");
    const muted = css("--muted", "#8a97ab");

    if (ts.length < 2) {
      ctx.fillStyle = muted; ctx.font = "13px system-ui"; ctx.textAlign = "center";
      ctx.fillText("collecting data…", w / 2, h / 2);
      return;
    }

    // y bounds
    let ymax = 0;
    if (model.stacked) {
      for (let i = 0; i < ts.length; i++) {
        let sum = 0;
        for (const s of series) sum += (s.values[i] || 0);
        if (sum > ymax) ymax = sum;
      }
    } else {
      for (const s of series) for (const v of s.values) if (v > ymax) ymax = v;
    }
    ymax = niceMax(ymax || 1);

    const x = (i) => padL + (plotW * i) / (ts.length - 1);
    const y = (v) => padT + plotH - (plotH * v) / ymax;

    // grid + y labels
    ctx.strokeStyle = grid; ctx.fillStyle = muted;
    ctx.font = "11px system-ui"; ctx.lineWidth = 1; ctx.textAlign = "right";
    const rows = 4;
    for (let r = 0; r <= rows; r++) {
      const vy = padT + (plotH * r) / rows;
      ctx.globalAlpha = 0.5;
      ctx.beginPath(); ctx.moveTo(padL, vy); ctx.lineTo(w - padR, vy); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillText(yFmt(ymax * (1 - r / rows)), padL - 6, vy + 3);
    }
    // x labels (start/mid/end)
    ctx.textAlign = "center";
    [0, Math.floor((ts.length - 1) / 2), ts.length - 1].forEach((i) => {
      ctx.fillText(fmtTime(ts[i]), x(i), h - 6);
    });

    // plot
    if (model.stacked) {
      const acc = new Array(ts.length).fill(0);
      for (let si = 0; si < series.length; si++) {
        const s = series[si];
        ctx.beginPath();
        for (let i = 0; i < ts.length; i++) ctx.lineTo(x(i), y(acc[i] + (s.values[i] || 0)));
        for (let i = ts.length - 1; i >= 0; i--) ctx.lineTo(x(i), y(acc[i]));
        ctx.closePath();
        ctx.fillStyle = hexA(s.color, 0.75); ctx.fill();
        for (let i = 0; i < ts.length; i++) acc[i] += (s.values[i] || 0);
      }
    } else {
      for (const s of series) {
        if (model.area) {
          ctx.beginPath();
          ctx.moveTo(x(0), y(0));
          for (let i = 0; i < ts.length; i++) ctx.lineTo(x(i), y(s.values[i] || 0));
          ctx.lineTo(x(ts.length - 1), y(0)); ctx.closePath();
          ctx.fillStyle = hexA(s.color, 0.12); ctx.fill();
        }
        ctx.beginPath();
        ctx.lineWidth = 2; ctx.strokeStyle = s.color; ctx.lineJoin = "round";
        for (let i = 0; i < ts.length; i++) {
          const px = x(i), py = y(s.values[i] || 0);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }

    // crosshair + points
    if (hoverIdx != null && hoverIdx >= 0 && hoverIdx < ts.length) {
      const hx = x(hoverIdx);
      ctx.strokeStyle = muted; ctx.globalAlpha = 0.5; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(hx, padT); ctx.lineTo(hx, padT + plotH); ctx.stroke();
      ctx.globalAlpha = 1;
      for (const s of series) {
        const py = y(s.values[hoverIdx] || 0);
        ctx.fillStyle = s.color;
        ctx.beginPath(); ctx.arc(hx, py, 3.2, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function onMove(canvas, e) {
    const model = canvas._model;
    if (!model || !model.ts || model.ts.length < 2) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const padL = 48, padR = 12;
    const plotW = rect.width - padL - padR;
    let idx = Math.round(((px - padL) / plotW) * (model.ts.length - 1));
    idx = Math.max(0, Math.min(model.ts.length - 1, idx));
    render(canvas, idx);
    const yFmt = model.yFmt || fmtNum;
    let rows = `<div class="tt-h">${fmtTime(model.ts[idx])}</div>`;
    for (const s of model.series) {
      rows += `<div class="tt-r"><span class="tt-dot" style="background:${s.color}"></span>${s.name}<b>${yFmt(s.values[idx] || 0)}</b></div>`;
    }
    showTip(e.clientX, e.clientY, rows);
  }

  /* Horizontal bars. items=[{label,value,color?}] */
  function barsH(canvas, items, opts) {
    opts = opts || {};
    const { ctx, w, h } = setup(canvas);
    const muted = css("--muted", "#8a97ab");
    const fmt = opts.valueFmt || fmtNum;
    items = (items || []).slice().sort((a, b) => b.value - a.value).slice(0, opts.top || 10);
    if (!items.length) { empty(ctx, w, h, muted); return; }
    const max = Math.max(...items.map((i) => i.value), 1);
    const labelW = opts.labelW || 92;
    const rowH = Math.min(34, (h - 6) / items.length);
    const barW = w - labelW - 56;
    ctx.font = "12px system-ui"; ctx.textBaseline = "middle";
    items.forEach((it, i) => {
      const cy = 4 + i * rowH + rowH / 2;
      ctx.fillStyle = muted; ctx.textAlign = "right";
      ctx.fillText(clip(it.label, 14), labelW - 8, cy);
      const bw = Math.max(2, (barW * it.value) / max);
      ctx.fillStyle = it.color || PALETTE[i % PALETTE.length];
      roundRect(ctx, labelW, cy - rowH * 0.32, bw, rowH * 0.64, 4); ctx.fill();
      ctx.fillStyle = css("--text", "#e6edf6"); ctx.textAlign = "left";
      ctx.fillText(fmt(it.value), labelW + bw + 8, cy);
    });
  }

  /* Donut chart. items=[{label,value,color?}] */
  function donut(canvas, items, opts) {
    opts = opts || {};
    const { ctx, w, h } = setup(canvas);
    const muted = css("--muted", "#8a97ab");
    items = (items || []).filter((i) => i.value > 0);
    const total = items.reduce((a, b) => a + b.value, 0);
    const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 6, r = R * 0.62;
    if (!total) { empty(ctx, w, h, muted); return; }
    let a0 = -Math.PI / 2;
    items.forEach((it, i) => {
      const a1 = a0 + (it.value / total) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, a0, a1); ctx.closePath();
      ctx.fillStyle = it.color || PALETTE[i % PALETTE.length]; ctx.fill();
      a0 = a1;
    });
    ctx.fillStyle = css("--surface", "#131a26");
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = css("--text", "#e6edf6"); ctx.font = "700 20px system-ui";
    ctx.fillText(opts.centerValue != null ? opts.centerValue : fmtNum(total), cx, cy - 6);
    ctx.fillStyle = muted; ctx.font = "11px system-ui";
    ctx.fillText(opts.centerLabel || "total", cx, cy + 14);
  }

  /* Sparkline (mini line) */
  function sparkline(canvas, values, color) {
    const { ctx, w, h } = setup(canvas);
    values = values || [];
    if (values.length < 2) return;
    const max = Math.max(...values, 0.0001), min = Math.min(...values, 0);
    const span = (max - min) || 1;
    const x = (i) => (w * i) / (values.length - 1);
    const y = (v) => h - 2 - ((h - 4) * (v - min)) / span;
    ctx.beginPath();
    ctx.moveTo(x(0), y(values[0]));
    for (let i = 1; i < values.length; i++) ctx.lineTo(x(i), y(values[i]));
    ctx.lineTo(x(values.length - 1), h); ctx.lineTo(x(0), h); ctx.closePath();
    ctx.fillStyle = hexA(color, 0.14); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x(0), y(values[0]));
    for (let i = 1; i < values.length; i++) ctx.lineTo(x(i), y(values[i]));
    ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.lineJoin = "round"; ctx.stroke();
  }

  /* Latency histogram from cumulative buckets [{le,count}] */
  function histogram(canvas, buckets) {
    const { ctx, w, h } = setup(canvas);
    const muted = css("--muted", "#8a97ab");
    buckets = (buckets || []).filter((b) => b.le < 1e300);
    if (buckets.length < 2) { empty(ctx, w, h, muted); return; }
    // convert cumulative -> per-bucket
    const bars = [];
    let prev = 0;
    for (const b of buckets) { bars.push({ le: b.le, c: Math.max(0, b.count - prev) }); prev = b.count; }
    const max = Math.max(...bars.map((b) => b.c), 1);
    const padB = 24, padT = 6, padL = 6, padR = 6;
    const bw = (w - padL - padR) / bars.length;
    ctx.font = "10px system-ui"; ctx.textAlign = "center";
    bars.forEach((b, i) => {
      const bh = ((h - padB - padT) * b.c) / max;
      const bx = padL + i * bw;
      ctx.fillStyle = PALETTE[0];
      roundRect(ctx, bx + 1, h - padB - bh, bw - 2, bh, 3); ctx.fill();
      if (i % Math.ceil(bars.length / 7) === 0) {
        ctx.fillStyle = muted;
        ctx.fillText(leLabel(b.le), bx + bw / 2, h - 8);
      }
    });
  }

  function leLabel(le) {
    if (le >= 1) return le + "s";
    if (le >= 0.001) return (le * 1000).toFixed(le * 1000 < 10 ? 1 : 0) + "ms";
    return (le * 1e6).toFixed(0) + "µs";
  }
  function empty(ctx, w, h, muted) {
    ctx.fillStyle = muted; ctx.font = "13px system-ui"; ctx.textAlign = "center";
    ctx.fillText("no data", w / 2, h / 2);
  }
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2); if (r < 0) r = 0;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function clip(s, n) { s = String(s || ""); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
  function hexA(hex, a) {
    hex = hex || "#4f8cff";
    const m = hex.replace("#", "");
    const r = parseInt(m.substring(0, 2), 16), g = parseInt(m.substring(2, 4), 16), b = parseInt(m.substring(4, 6), 16);
    return `rgba(${r},${g},${b},${a})`;
  }

  window.Charts = {
    timeseries, barsH, donut, sparkline, histogram,
    PALETTE, fmtNum, fmtBytes, fmtTime, hexA,
  };
})();
