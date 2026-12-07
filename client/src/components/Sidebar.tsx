import { Folder, PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useFolders } from "../hooks/useFolders";
import { NAV_ITEMS } from "../lib/navItems";
import Avatar from "./Avatar";
import Logo from "./Logo";

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  onAdd: () => void;
}

const ROW =
  "flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.9375rem] font-medium transition-colors";

/** Tablet/desktop navigation. Collapses to an icon rail to give recipes more room. */
export default function Sidebar({ collapsed, onToggle, onAdd }: SidebarProps) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [search] = useSearchParams();
  const { tree } = useFolders();
  const activeFolder = pathname === "/recipes" ? search.get("folder") : null;

  const rowClass = (active: boolean) =>
    `${ROW} ${active ? "bg-nav-active text-nav-fg" : "text-nav-fg/75 hover:bg-nav-hover hover:text-nav-fg"} ${
      collapsed ? "justify-center px-0" : ""
    }`;

  return (
    <aside
      className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-nav-line bg-nav pt-safe text-nav-fg transition-[width] duration-200 md:flex ${
        collapsed ? "w-[4.75rem]" : "w-64"
      }`}
      style={{ paddingLeft: "env(safe-area-inset-left)" }}
      aria-label="Main"
    >
      <div className={`flex h-16 items-center gap-2 px-4 ${collapsed ? "justify-center" : ""}`}>
        {!collapsed && (
          <Link to="/dashboard" className="flex min-h-11 flex-1 items-center gap-2 rounded-xl">
            <Logo className="size-8 text-nav-fg" />
            <span className="font-display text-xl font-bold tracking-tight">dinnerparty</span>
          </Link>
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className="grid size-11 place-items-center rounded-full text-nav-fg/75 hover:bg-nav-hover hover:text-nav-fg"
        >
          {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
        </button>
      </div>

      <div className="px-3 pb-3">
        <button
          type="button"
          onClick={onAdd}
          aria-label="New recipe"
          title="New recipe"
          className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-btn font-semibold text-btn-fg transition-opacity hover:opacity-90`}
        >
          <Plus className="size-5" />
          {!collapsed && "New recipe"}
        </button>
      </div>

      <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-3 pb-3">
        {NAV_ITEMS.map((item) => {
          const active = item.match(pathname, search) && !activeFolder;
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? "page" : undefined}
              title={collapsed ? item.label : undefined}
              className={rowClass(active)}
            >
              <item.icon className="size-5 shrink-0" aria-hidden />
              {collapsed ? <span className="sr-only">{item.label}</span> : item.label}
            </Link>
          );
        })}

        {!collapsed && tree.length > 0 && (
          <>
            <h2 className="mt-6 mb-1 px-3 font-sans text-sm font-semibold text-nav-fg/60">
              Folders
            </h2>
            {tree.map(({ folder }) => {
              const active = activeFolder === folder.id;
              return (
                <Link
                  key={folder.id}
                  to={`/recipes?folder=${folder.id}`}
                  aria-current={active ? "page" : undefined}
                  className={rowClass(active)}
                >
                  <Folder
                    className="size-4.5 shrink-0"
                    style={folder.color ? { color: folder.color } : undefined}
                    aria-hidden
                  />
                  <span className="truncate">{folder.name}</span>
                </Link>
              );
            })}
          </>
        )}
      </nav>

      <div className="border-t border-nav-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Link
          to="/profile"
          aria-current={pathname === "/profile" ? "page" : undefined}
          title={collapsed ? "Profile" : undefined}
          className={`${rowClass(pathname === "/profile")} py-1.5`}
        >
          <Avatar name={user?.displayName ?? ""} url={user?.avatarUrl} className="size-8" />
          {collapsed ? (
            <span className="sr-only">Profile</span>
          ) : (
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{user?.displayName}</span>
              <span className="block truncate text-xs text-nav-fg/60">{user?.email}</span>
            </span>
          )}
        </Link>
      </div>
    </aside>
  );
}
