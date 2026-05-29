import { useEffect } from "react";
import { create } from "zustand";
import * as Dialog from "@radix-ui/react-dialog";
import { Command } from "cmdk";
import { useNavigate } from "react-router-dom";
import { Search, CornerDownLeft } from "lucide-react";
import { NAV } from "@/nav";
import { useSettings } from "@/lib/store";

interface PaletteState { open: boolean; setOpen: (o: boolean) => void; toggle: () => void; }
export const usePalette = create<PaletteState>((set) => ({
  open: false,
  setOpen: (o) => set({ open: o }),
  toggle: () => set((s) => ({ open: !s.open })),
}));

export function CommandPalette() {
  const { open, setOpen } = usePalette();
  const navigate = useNavigate();
  const toggleTheme = useSettings((s) => s.toggleTheme);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // ⌘/Ctrl+K — also matches the same physical key in other layouts
      // (e.g. Cyrillic "л") via both e.key and the layout-independent e.code.
      const key = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && (key === "k" || key === "л" || e.code === "KeyK")) {
        e.preventDefault();
        usePalette.getState().toggle();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const go = (path: string) => { navigate(path); setOpen(false); };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/55" />
        <div className="pointer-events-none fixed inset-0 z-[91] flex items-start justify-center px-4 pt-[16vh]">
        <Dialog.Content className="pointer-events-auto w-full max-w-xl overflow-hidden rounded-xl border bg-popover shadow-[0_30px_80px_-20px_rgb(0_0_0/0.8)] animate-in">
          <Dialog.Title className="sr-only">Command menu</Dialog.Title>
          <Command label="Command menu" className="w-full">
            <div className="flex items-center gap-2 border-b px-4">
              <Search size={17} className="text-muted-foreground" />
              <Command.Input autoFocus placeholder="Jump to a page or run an action…" className="h-12 w-full bg-transparent text-[14px] outline-none placeholder:text-muted-foreground/70" />
              <kbd className="rounded border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">ESC</kbd>
            </div>
            <Command.List className="max-h-[58vh] overflow-auto p-2 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10.5px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground/70">
              <Command.Empty className="py-8 text-center text-sm text-muted-foreground">No results.</Command.Empty>
              {NAV.map((g) => (
                <Command.Group key={g.group} heading={g.group}>
                  {g.items.map((it) => (
                    <Command.Item
                      key={it.id}
                      value={`${it.title} ${it.id} ${it.sub}`}
                      onSelect={() => go(it.path)}
                      className="flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-[13px] data-[selected=true]:bg-muted"
                    >
                      <span className="text-muted-foreground">{it.icon}</span>
                      <span className="font-medium">{it.title}</span>
                      <span className="truncate text-xs text-muted-foreground/70">— {it.sub}</span>
                      <CornerDownLeft size={13} className="ml-auto text-muted-foreground/40" />
                    </Command.Item>
                  ))}
                </Command.Group>
              ))}
              <Command.Group heading="Actions">
                <Command.Item value="toggle theme dark light" onSelect={() => { toggleTheme(); setOpen(false); }} className="flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-[13px] data-[selected=true]:bg-muted">
                  <span className="font-medium">Toggle theme</span>
                </Command.Item>
              </Command.Group>
            </Command.List>
          </Command>
        </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
