import { BookOpen, House, Plus, Settings2 } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import Avatar from "./Avatar";

const TABS = [
  { label: "Home", to: "/dashboard", icon: House, match: (p: string) => p === "/dashboard" },
  {
    label: "Recipes",
    to: "/recipes",
    icon: BookOpen,
    match: (p: string) => p.startsWith("/recipes"),
  },
] as const;

const TAB =
  "flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-semibold transition-colors";

/** Phone navigation: thumb-reachable tabs with a central add button. */
export default function TabBar({ onAdd }: { onAdd: () => void }) {
  const { user } = useAuth();
  const { pathname } = useLocation();

  const tabClass = (active: boolean) => `${TAB} ${active ? "text-nav-fg" : "text-nav-fg/60"}`;
  const pill = (active: boolean) =>
    `grid h-7 w-14 place-items-center rounded-full transition-colors ${active ? "bg-nav-active" : ""}`;

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-nav-line bg-nav/95 pb-safe backdrop-blur-xl md:hidden"
      style={{
        paddingLeft: "env(safe-area-inset-left)",
        paddingRight: "env(safe-area-inset-right)",
      }}
    >
      <div className="flex h-[var(--tabbar-h)] items-stretch px-1">
        {TABS.map((t) => {
          const active = t.match(pathname);
          return (
            <Link
              key={t.to}
              to={t.to}
              aria-current={active ? "page" : undefined}
              className={tabClass(active)}
            >
              <span className={pill(active)}>
                <t.icon className="size-5" aria-hidden />
              </span>
              {t.label}
            </Link>
          );
        })}

        <div className="flex flex-1 items-center justify-center">
          <button
            type="button"
            onClick={onAdd}
            aria-label="Add a recipe"
            className="grid size-12 place-items-center rounded-2xl bg-btn text-btn-fg shadow-lg transition-transform active:scale-95"
          >
            <Plus className="size-6" strokeWidth={2.5} />
          </button>
        </div>

        <Link
          to="/settings"
          aria-current={pathname === "/settings" ? "page" : undefined}
          className={tabClass(pathname === "/settings")}
        >
          <span className={pill(pathname === "/settings")}>
            <Settings2 className="size-5" aria-hidden />
          </span>
          Settings
        </Link>
        <Link
          to="/profile"
          aria-current={pathname === "/profile" ? "page" : undefined}
          className={tabClass(pathname === "/profile")}
        >
          <span className={pill(pathname === "/profile")}>
            <Avatar name={user?.displayName ?? ""} url={user?.avatarUrl} className="size-6" />
          </span>
          You
        </Link>
      </div>
    </nav>
  );
}
