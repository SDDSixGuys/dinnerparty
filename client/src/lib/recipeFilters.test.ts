import { describe, expect, it } from "vitest";
import {
  countFilters,
  filtersFromParams,
  toListParams,
  toggleIn,
  writeFilters,
} from "./recipeFilters";

describe("recipe filters", () => {
  it("reads filters from the URL", () => {
    const f = filtersFromParams(new URLSearchParams("difficulty=easy,hard&maxTime=30&q=soup"));
    expect(f).toEqual({ difficulty: ["easy", "hard"], course: [], cuisine: [], maxTime: 30 });
    expect(countFilters(f)).toBe(3);
  });

  it("ignores junk values", () => {
    expect(filtersFromParams(new URLSearchParams("maxTime=abc")).maxTime).toBeUndefined();
  });

  it("writes filters back without touching other params", () => {
    const next = writeFilters(new URLSearchParams("q=soup&course=Lunch"), {
      difficulty: ["easy"],
      course: [],
      cuisine: [],
    });
    expect(next.get("q")).toBe("soup");
    expect(next.get("difficulty")).toBe("easy");
    expect(next.has("course")).toBe(false);
  });

  it("builds API params, omitting empty values", () => {
    const params = toListParams(
      { difficulty: [], course: ["Dinner"], cuisine: [], maxTime: 45 },
      { q: "pasta", favorites: true }
    );
    expect(params).toEqual({ q: "pasta", isFavorite: true, course: ["Dinner"], maxTotalTime: 45 });
  });

  it("toggles values in a list", () => {
    expect(toggleIn(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleIn(["a", "b"], "a")).toEqual(["b"]);
  });
});
