import { describe, expect, it } from "vitest";
import { parseIngredient, parseQuantity } from "../../../src/services/import/ingredientParser";

describe("parseQuantity", () => {
  it.each([
    ["1", 1],
    ["1.5", 1.5],
    ["1,5", 1.5],
    ["1/2", 0.5],
    ["1 1/2", 1.5],
    ["1,000", 1000],
  ])("%s -> %d", (raw, n) => expect(parseQuantity(raw)).toBe(n));
});

describe("parseIngredient", () => {
  it.each([
    [
      "2 cups all-purpose flour, sifted",
      { quantity: 2, unit: "cup", name: "all-purpose flour", notes: "sifted" },
    ],
    ["1 1/2 tsp salt", { quantity: 1.5, unit: "tsp", name: "salt" }],
    ["½ cup sugar", { quantity: 0.5, unit: "cup", name: "sugar" }],
    ["1½ cups milk", { quantity: 1.5, unit: "cup", name: "milk" }],
    ["2-3 cloves garlic, minced", { quantity: 2, unit: "clove", name: "garlic", notes: "minced" }],
    ["1 to 2 Tbsp. olive oil", { quantity: 1, unit: "tbsp", name: "olive oil" }],
    ["1 T butter", { quantity: 1, unit: "tbsp", name: "butter" }],
    ["1 t vanilla", { quantity: 1, unit: "tsp", name: "vanilla" }],
    ["200g butter", { quantity: 200, unit: "g", name: "butter" }],
    ["1.5 kg chicken thighs", { quantity: 1.5, unit: "kg", name: "chicken thighs" }],
    ["3 large eggs", { quantity: 3, name: "large eggs" }],
    ["2 garlic cloves", { quantity: 2, name: "garlic cloves" }],
    [
      "1 (14 oz) can diced tomatoes",
      { quantity: 1, unit: "can", name: "diced tomatoes", notes: "14 oz" },
    ],
    [
      "1 can (400g) chickpeas, drained",
      { quantity: 1, unit: "can", name: "chickpeas", notes: "400g; drained" },
    ],
    ["8 fl oz cream", { quantity: 8, unit: "fl oz", name: "cream" }],
    ["1 cup of rice", { quantity: 1, unit: "cup", name: "rice" }],
    ["2 carrots (optional)", { quantity: 2, name: "carrots", notes: "optional" }],
    ["Salt and pepper, to taste", { name: "Salt and pepper, to taste" }],
    ["&frac12; cup cream &amp; milk", { quantity: 0.5, unit: "cup", name: "cream & milk" }],
    ["2 cups", { name: "2 cups" }],
  ])("%s", (line, expected) => {
    expect(parseIngredient(line)).toEqual(expected);
  });

  it("keeps the group and drops empty lines", () => {
    expect(parseIngredient("1 lemon", "For the dressing")).toEqual({
      quantity: 1,
      name: "lemon",
      group: "For the dressing",
    });
    expect(parseIngredient("   ")).toBeUndefined();
  });
});
