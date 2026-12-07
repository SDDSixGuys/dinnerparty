import { BookOpen, Heart, House, Settings2, type LucideIcon } from "lucide-react";

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Active when the path matches and, if set, this search param is present. */
  match: (pathname: string, search: URLSearchParams) => boolean;
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: "Home",
    to: "/dashboard",
    icon: House,
    match: (p) => p === "/dashboard",
  },
  {
    label: "Recipes",
    to: "/recipes",
    icon: BookOpen,
    match: (p, s) => p.startsWith("/recipes") && s.get("fav") !== "1",
  },
  {
    label: "Favourites",
    to: "/recipes?fav=1",
    icon: Heart,
    match: (p, s) => p === "/recipes" && s.get("fav") === "1",
  },
  {
    label: "Settings",
    to: "/settings",
    icon: Settings2,
    match: (p) => p === "/settings",
  },
];
