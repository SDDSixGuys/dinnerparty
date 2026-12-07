import { useCallback, useState } from "react";
import { useMediaQuery } from "./useMediaQuery";

const KEY = "dinnerparty-sidebar";
type Pref = "auto" | "expanded" | "collapsed";

function readPref(): Pref {
  try {
    const v = localStorage.getItem(KEY);
    return v === "expanded" || v === "collapsed" ? v : "auto";
  } catch {
    return "auto";
  }
}

/**
 * Sidebar starts as an icon rail on tablet portrait (more room for recipes) and expanded on
 * wide screens, until the user picks; their choice is remembered on this device.
 */
export function useSidebarCollapsed(): [boolean, () => void] {
  const wide = useMediaQuery("(min-width: 80rem)");
  const [pref, setPref] = useState<Pref>(readPref);
  const collapsed = pref === "auto" ? !wide : pref === "collapsed";

  const toggle = useCallback(() => {
    const next: Pref = collapsed ? "expanded" : "collapsed";
    setPref(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // per-device convenience only
    }
  }, [collapsed]);

  return [collapsed, toggle];
}
