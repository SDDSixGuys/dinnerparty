import { useEffect, useState } from "react";

/**
 * Keeps the screen on while `enabled` (Screen Wake Lock API). Browsers drop the lock whenever
 * the page is hidden, so it is re-requested when the tab becomes visible again.
 * Returns whether a lock is currently held; false where the API isn't supported.
 */
export function useWakeLock(enabled: boolean): { supported: boolean; active: boolean } {
  const supported = typeof navigator !== "undefined" && "wakeLock" in navigator;
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!enabled || !supported) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquire = async () => {
      if (document.visibilityState !== "visible" || (sentinel && !sentinel.released)) return;
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (cancelled) {
          void lock.release();
          return;
        }
        sentinel = lock;
        setActive(true);
        lock.addEventListener("release", () => {
          if (!cancelled) setActive(false);
        });
      } catch {
        // Denied (low battery, permissions policy). Cooking still works, the screen may dim.
        setActive(false);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") void acquire();
    };

    void acquire();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      if (sentinel && !sentinel.released) void sentinel.release();
      setActive(false);
    };
  }, [enabled, supported]);

  return { supported, active: enabled && active };
}
