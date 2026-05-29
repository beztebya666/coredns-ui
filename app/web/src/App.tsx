import { Outlet } from "react-router-dom";
import { Sidebar } from "./components/layout/Sidebar";
import { Topbar } from "./components/layout/Topbar";
import { CommandPalette } from "./components/layout/CommandPalette";
import { ShortcutsHelp } from "./components/layout/ShortcutsHelp";
import { Toaster } from "./components/layout/Toaster";

export function App() {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="mx-auto w-full max-w-[1600px] flex-1 px-6 py-6">
          <Outlet />
        </main>
      </div>
      <CommandPalette />
      <ShortcutsHelp />
      <Toaster />
    </div>
  );
}
