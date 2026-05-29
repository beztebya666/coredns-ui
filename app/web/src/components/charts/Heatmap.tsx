function lbl(b: any): string {
  if (typeof b !== "number") return "∞";
  if (b >= 1000) return b / 1000 + "s";
  if (b >= 1) return b + "ms";
  return Math.round(b * 1000) + "µs";
}

export function Heatmap({ names, bounds, rows }: { names: string[]; bounds: any[]; rows: number[][] }) {
  const max = Math.max(1, ...rows.flat());
  if (!names?.length) return <div className="py-10 text-center text-sm text-muted-foreground">no data</div>;
  return (
    <div className="overflow-x-auto">
      <div className="inline-block min-w-full">
        <div className="flex">
          <div className="w-32 flex-none" />
          {bounds.map((b, i) => (
            <div key={i} className="w-10 flex-none text-center text-[9px] text-muted-foreground">≤{lbl(b)}</div>
          ))}
        </div>
        {names.map((n, ri) => (
          <div key={n} className="flex items-center">
            <div className="w-32 flex-none truncate pr-2 text-right text-[11px] text-muted-foreground" title={n}>{n}</div>
            {(rows[ri] || []).map((c, ci) => {
              const t = c / max;
              return (
                <div key={ci} className="m-[1px] h-7 w-[38px] flex-none rounded-sm text-center text-[9px] leading-7"
                  title={`${n} · ≤${lbl(bounds[ci])} · ${c}`}
                  style={{ background: c ? `rgba(91,140,255,${0.08 + 0.85 * t})` : "rgba(255,255,255,0.03)", color: t > 0.5 ? "#fff" : "var(--tw-prose, #8a94a6)" }}>
                  {c || ""}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
