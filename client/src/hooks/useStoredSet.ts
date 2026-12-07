import { useCallback, useState } from "react";

function read(key: string): Set<string> {
  try {
    const raw = sessionStorage.getItem(key);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function write(key: string, value: Set<string>): void {
  try {
    if (value.size) sessionStorage.setItem(key, JSON.stringify([...value]));
    else sessionStorage.removeItem(key);
  } catch {
    // Storage unavailable: progress just won't survive a reload.
  }
}

/**
 * A set of ids kept in sessionStorage, e.g. ticked-off ingredients, so cooking progress
 * survives an accidental reload or the tab being evicted on a phone.
 */
export function useStoredSet(key: string) {
  const [items, setItems] = useState(() => read(key));

  const toggle = useCallback(
    (id: string) => {
      setItems((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        write(key, next);
        return next;
      });
    },
    [key]
  );

  const clear = useCallback(() => {
    setItems(new Set());
    write(key, new Set());
  }, [key]);

  return { items, toggle, clear };
}
