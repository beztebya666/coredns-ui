import { useMemo } from "react";
import { useSettings } from "@/lib/store";

function readVar(name: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v ? `hsl(${v})` : "#888";
}

export function useChartTheme() {
  const theme = useSettings((s) => s.theme);
  return useMemo(
    () => ({
      grid: theme === "dark" ? "rgba(255,255,255,0.055)" : "rgba(16,24,40,0.08)",
      axis: theme === "dark" ? "#6b7688" : "#8893a6",
      text: readVar("--foreground"),
    }),
    [theme]
  );
}
