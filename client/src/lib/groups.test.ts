import { describe, expect, it } from "vitest";
import { groupRuns } from "./groups";

describe("groupRuns", () => {
  it("keeps ungrouped lists as one group", () => {
    const g = groupRuns([{ n: 1 }, { n: 2 }] as Array<{ n: number; group?: string }>);
    expect(g).toHaveLength(1);
    expect(g[0].name).toBeUndefined();
    expect(g[0].items.map((i) => i.index)).toEqual([0, 1]);
  });

  it("splits consecutive runs by group name, preserving indexes", () => {
    const g = groupRuns([
      { group: "Dough" },
      { group: "Dough " },
      { group: "Filling" },
      { group: undefined },
    ]);
    expect(g.map((x) => x.name)).toEqual(["Dough", "Filling", undefined]);
    expect(g[1].items[0].index).toBe(2);
  });
});
