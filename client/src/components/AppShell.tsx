import { Suspense, useCallback, useMemo, useState } from "react";
import { Outlet } from "react-router-dom";
import { useScrollReset } from "../hooks/useScrollReset";
import type { ShellContext } from "../hooks/useShell";
import { useSidebarCollapsed } from "../hooks/useSidebarCollapsed";
import ActiveTimers from "./ActiveTimers";
import AddRecipeSheet from "./AddRecipeSheet";
import PageSkeleton from "./PageSkeleton";
import Sidebar from "./Sidebar";
import TabBar from "./TabBar";

/** Signed-in layout: sidebar (tablet/desktop) or bottom tabs (phone) around the page. */
export default function AppShell() {
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();
  const [addOpen, setAddOpen] = useState(false);
  const [addFolderId, setAddFolderId] = useState<string | undefined>();
  useScrollReset();

  const openAddRecipe = useCallback((folderId?: string) => {
    setAddFolderId(folderId);
    setAddOpen(true);
  }, []);
  const context = useMemo<ShellContext>(() => ({ openAddRecipe }), [openAddRecipe]);

  return (
    <div className="min-h-dvh bg-bg text-fg md:flex">
      <a
        href="#main"
        className="sr-only z-50 rounded-xl bg-btn px-4 py-3 text-btn-fg focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <Sidebar collapsed={collapsed} onToggle={toggleCollapsed} onAdd={() => openAddRecipe()} />
      <main id="main" className="min-w-0 flex-1 pb-tabbar md:pb-10">
        <Suspense fallback={<PageSkeleton />}>
          <Outlet context={context} />
        </Suspense>
      </main>
      <ActiveTimers />
      <TabBar onAdd={() => openAddRecipe()} />
      <AddRecipeSheet open={addOpen} onClose={() => setAddOpen(false)} folderId={addFolderId} />
    </div>
  );
}
