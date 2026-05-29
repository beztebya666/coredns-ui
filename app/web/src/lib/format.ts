export function fmtNum(n: number | undefined | null, d = 1): string {
  if (n == null || isNaN(n)) return "—";
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(2) + "B";
  if (a >= 1e6) return (n / 1e6).toFixed(2) + "M";
  if (a >= 1e3) return (n / 1e3).toFixed(1) + "k";
  if (a >= 100) return n.toFixed(0);
  if (a >= 1) return n.toFixed(d);
  if (a === 0) return "0";
  return n.toFixed(2);
}

export function fmtInt(n: number | undefined | null): string {
  if (n == null || isNaN(n)) return "—";
  return Math.round(n).toLocaleString("en-US");
}

export function fmtBytes(n: number | undefined | null): string {
  if (!n || isNaN(n)) return "0 B";
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return v.toFixed(i === 0 ? 0 : 1) + " " + u[i];
}

export function fmtMs(n: number | undefined | null, d = 2): string {
  if (n == null || isNaN(n)) return "—";
  if (n >= 1000) return (n / 1000).toFixed(2) + " s";
  return n.toFixed(d) + " ms";
}

export function pct(n: number | undefined | null, d = 1): string {
  if (n == null || isNaN(n)) return "—";
  return (n * 100).toFixed(d) + "%";
}

export function ago(sec: number | undefined | null): string {
  if (sec == null) return "—";
  sec = Math.max(0, Math.floor(sec));
  if (sec < 60) return sec + "s";
  if (sec < 3600) return Math.floor(sec / 60) + "m " + (sec % 60) + "s";
  if (sec < 86400) return Math.floor(sec / 3600) + "h " + Math.floor((sec % 3600) / 60) + "m";
  return Math.floor(sec / 86400) + "d " + Math.floor((sec % 86400) / 3600) + "h";
}

export function fmtClock(ms: number): string {
  const d = new Date(ms);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function fmtDate(s: string): string {
  try {
    return new Date(s).toLocaleString();
  } catch {
    return s;
  }
}
