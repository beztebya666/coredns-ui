// Chart palette — vivid hexes that read well on both dark and light themes.
export const CHART = [
  "#5b8cff", // blue
  "#34d399", // green
  "#f5b740", // amber
  "#f87171", // red
  "#a78bfa", // violet
  "#34d3ee", // cyan
  "#fb923c", // orange
  "#f472b6", // pink
];

export const RCODE_COLORS: Record<string, string> = {
  NOERROR: "#34d399",
  NXDOMAIN: "#f5b740",
  SERVFAIL: "#f87171",
  REFUSED: "#fb923c",
  FORMERR: "#f472b6",
  NOTIMP: "#a78bfa",
  "": "#94a3b8",
};

export function rcodeColor(code: string) {
  return RCODE_COLORS[code] ?? "#94a3b8";
}
