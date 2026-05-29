import { create } from "zustand";

export interface ToastItem {
  id: number;
  kind: "ok" | "err" | "info";
  title?: string;
  msg: string;
}

interface ToastState {
  toasts: ToastItem[];
  push: (t: Omit<ToastItem, "id">) => void;
  remove: (id: number) => void;
}

export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  push: (t) => {
    const id = Date.now() + Math.random();
    set((s) => ({ toasts: [...s.toasts, { ...t, id }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), t.kind === "err" ? 6000 : 3500);
  },
  remove: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));

export const toast = {
  ok: (msg: string, title?: string) => useToasts.getState().push({ kind: "ok", msg, title }),
  err: (msg: string, title?: string) => useToasts.getState().push({ kind: "err", msg, title }),
  info: (msg: string, title?: string) => useToasts.getState().push({ kind: "info", msg, title }),
};
