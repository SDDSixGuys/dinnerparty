import { describe, expect, it } from "vitest";
import type { Recipe } from "../../src/models";
import { searchRecipes } from "../../src/services/RecipeService";

const base: Omit<Recipe, "id" | "title" | "updatedAt"> = {
  userId: "u",
  ingredients: [],
  instructions: [],
  prepTimeMinutes: 0,
  cookTimeMinutes: 0,
  totalTimeMinutes: 30,
  servings: 4,
  difficulty: "easy",
  tags: [],
  folderIds: [],
  sourceType: "manual",
  isFavorite: false,
  createdAt: "2026-01-01T00:00:00.000Z",
};
const r = (id: string, title: string, extra: Partial<Recipe> = {}): Recipe => ({
  ...base,
  id,
  title,
  updatedAt: `2026-01-0${id}T00:00:00.000Z`,
  ...extra,
});

const recipes = [
  r("1", "Chicken Curry", { cuisine: "Indian", totalTimeMinutes: 60 }),
  r("2", "Pancakes", { ingredients: [{ name: "chicken egg" }], difficulty: "medium" }),
  r("3", "Caesar Salad", { isFavorite: true, folderIds: ["f1"] }),
];

describe("searchRecipes", () => {
  it("ranks title matches above ingredient matches", () => {
    expect(searchRecipes(recipes, { q: "chicken" }).map((x) => x.id)).toEqual(["1", "2"]);
  });

  it("supports subsequence (fuzzy) matches", () => {
    expect(searchRecipes(recipes, { q: "cesr" }).map((x) => x.id)).toEqual(["3"]);
  });

  it("applies structured filters, case-insensitively for cuisine", () => {
    expect(searchRecipes(recipes, { cuisine: ["indian"] }).map((x) => x.id)).toEqual(["1"]);
    expect(searchRecipes(recipes, { maxTotalTime: 30 }).map((x) => x.id)).toEqual(["3", "2"]);
    expect(searchRecipes(recipes, { isFavorite: true, folderId: "f1" }).map((x) => x.id)).toEqual([
      "3",
    ]);
    expect(searchRecipes(recipes, { difficulty: ["medium"] }).map((x) => x.id)).toEqual(["2"]);
  });

  it("sorts unfiltered results by most recently updated", () => {
    expect(searchRecipes(recipes, {}).map((x) => x.id)).toEqual(["3", "2", "1"]);
  });
});
