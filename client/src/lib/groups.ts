export interface Group<T> {
  name?: string;
  items: Array<{ item: T; index: number }>;
}

/**
 * Splits a list into runs that share the same `group` label ("For the sauce", ...), keeping
 * the original order and each item's index (used for stable ids like checked state).
 */
export function groupRuns<T extends { group?: string }>(items: T[]): Group<T>[] {
  const groups: Group<T>[] = [];
  items.forEach((item, index) => {
    const name = item.group?.trim() || undefined;
    const last = groups[groups.length - 1];
    if (last && last.name === name) last.items.push({ item, index });
    else groups.push({ name, items: [{ item, index }] });
  });
  return groups;
}
