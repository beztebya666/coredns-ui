import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Theme = "dark" | "light";

export function applyTheme(t: Theme) {
  const el = document.documentElement;
  el.classList.toggle("dark", t === "dark");
  el.classList.toggle("light", t === "light");
}

interface SettingsState {
  theme: Theme;
  refreshMs: number;
  range: string;
  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
  setRefreshMs: (n: number) => void;
  setRange: (r: string) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      theme: "dark",
      refreshMs: 10000,
      range: "15m",
      setTheme: (t) => {
        applyTheme(t);
        set({ theme: t });
      },
      toggleTheme: () => {
        const t = get().theme === "dark" ? "light" : "dark";
        applyTheme(t);
        set({ theme: t });
      },
      setRefreshMs: (n) => set({ refreshMs: n }),
      setRange: (r) => set({ range: r }),
    }),
    {
      name: "cdui-settings",
      onRehydrateStorage: () => (state) => {
        if (state) applyTheme(state.theme);
      },
    }
  )
);
