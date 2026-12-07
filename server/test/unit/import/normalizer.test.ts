import { describe, expect, it } from "vitest";
import { ValidationError } from "../../../src/errors/AppError";
import { RecipeNormalizer, resolveImageUrl } from "../../../src/services/import/RecipeNormalizer";

const PAGE = "https://blog.example.com/2024/05/soup/";
const normalizer = new RecipeNormalizer();

describe("resolveImageUrl", () => {
  it("resolves relative URLs against the page", () => {
    expect(resolveImageUrl("/img/soup.jpg", PAGE)).toBe("https://blog.example.com/img/soup.jpg");
    expect(resolveImageUrl("soup.jpg", PAGE)).toBe(
      "https://blog.example.com/2024/05/soup/soup.jpg"
    );
    expect(resolveImageUrl("//cdn.example.com/a.png", PAGE)).toBe("https://cdn.example.com/a.png");
  });

  it("keeps only https, rejects junk and over-long URLs", () => {
    expect(resolveImageUrl("http://cdn.example.com/a.png", PAGE)).toBeUndefined();
    expect(resolveImageUrl("/a.png", "http://insecure.example.com/")).toBeUndefined();
    expect(resolveImageUrl("javascript:alert(1)", PAGE)).toBeUndefined();
    expect(resolveImageUrl("data:image/png;base64,AAAA", PAGE)).toBeUndefined();
    expect(resolveImageUrl(`https://a.example.com/${"x".repeat(2100)}`, PAGE)).toBeUndefined();
    expect(resolveImageUrl(42, PAGE)).toBeUndefined();
  });
});

describe("RecipeNormalizer", () => {
  it("clamps, truncates, drops empties and renumbers steps", () => {
    const r = normalizer.normalize(
      {
        title: "  " + "T".repeat(250),
        description: "d".repeat(3000),
        ingredients: [
          { name: "salt", quantity: "2" },
          { name: "   " },
          "not an object",
          { name: "n".repeat(300), unit: "u".repeat(60), quantity: -1 },
          ...Array.from({ length: 250 }, (_, i) => ({ name: `item ${i}` })),
        ],
        instructions: [
          { text: "" },
          { text: "First", timerMinutes: 5000 },
          { text: "s".repeat(6000), stepName: "Second" },
          ...Array.from({ length: 150 }, () => ({ text: "more" })),
        ],
        prepTimeMinutes: 20000,
        cookTimeMinutes: "12.6",
        servings: 5000,
        difficulty: "Medium",
        notes: 123,
      },
      PAGE
    );
    expect(r.title).toHaveLength(200);
    expect(r.description).toHaveLength(2000);
    expect(r.ingredients).toHaveLength(200);
    expect(r.ingredients[0]).toEqual({ name: "salt", quantity: 2 });
    expect(r.ingredients[1].name).toHaveLength(200);
    expect(r.ingredients[1].unit).toHaveLength(50);
    expect(r.ingredients[1].quantity).toBeUndefined();
    expect(r.instructions).toHaveLength(100);
    expect(r.instructions[0]).toEqual({ stepNumber: 1, text: "First", timerMinutes: 1440 });
    expect(r.instructions[1].text).toHaveLength(5000);
    expect(r.instructions.map((s) => s.stepNumber)).toEqual(
      Array.from({ length: 100 }, (_, i) => i + 1)
    );
    expect(r.prepTimeMinutes).toBe(10_080);
    expect(r.cookTimeMinutes).toBe(13);
    expect(r.totalTimeMinutes).toBe(10_080);
    expect(r.servings).toBe(1000);
    expect(r.difficulty).toBe("medium");
    expect(r.notes).toBe("123");
  });

  it("computes total time and ignores invalid difficulty/garbage arrays", () => {
    const r = normalizer.normalize(
      {
        title: "Soup",
        prepTimeMinutes: 5,
        cookTimeMinutes: 25,
        difficulty: "insane",
        ingredients: "nope",
      },
      PAGE
    );
    expect(r).toEqual({
      title: "Soup",
      ingredients: [],
      instructions: [],
      prepTimeMinutes: 5,
      cookTimeMinutes: 25,
      totalTimeMinutes: 30,
    });
    expect(RecipeNormalizer.isUsable(r)).toBe(false);
  });

  it("requires a title", () => {
    expect(() => normalizer.normalize({ title: "  ", ingredients: [{ name: "x" }] }, PAGE)).toThrow(
      ValidationError
    );
  });
});
