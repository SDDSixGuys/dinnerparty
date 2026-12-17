import { describe, expect, it, vi } from "vitest";
import { ValidationError } from "../../../src/errors/AppError";
import { JsonLdRecipeExtractor } from "../../../src/services/import/JsonLdRecipeExtractor";
import { RecipeNormalizer } from "../../../src/services/import/RecipeNormalizer";
import type { QuotaStore, RawRecipe } from "../../../src/services/import/types";
import { UrlRecipeImporter, quotaScopes } from "../../../src/services/import/UrlRecipeImporter";
import { importPageSchema } from "../../../src/schemas/recipe.schema";

class FakeQuotas implements QuotaStore {
  used = new Map<string, number>();
  async tryConsume(scope: string, limit: number) {
    const n = this.used.get(scope) ?? 0;
    if (n >= limit) return false;
    this.used.set(scope, n + 1);
    return true;
  }
  async refund(scope: string) {
    this.used.set(scope, Math.max(0, (this.used.get(scope) ?? 0) - 1));
  }
}

const STEW: RawRecipe = {
  title: "Stew",
  ingredients: [{ name: "beef" }],
  instructions: [{ text: "Simmer." }],
};

function setup() {
  const quotas = new FakeQuotas();
  const fallback = { name: "fake-llm", extract: vi.fn(async () => STEW) };
  const fetcher = { fetch: vi.fn() };
  const importer = new UrlRecipeImporter({
    fetcher,
    structured: new JsonLdRecipeExtractor(),
    fallback,
    normalizer: new RecipeNormalizer(),
    quotas,
    limits: { perUserDaily: 5, aiGlobalDaily: 5, aiPerUserHourly: 5 },
  });
  return { importer, quotas, fallback, fetcher };
}

const SOURCE = "https://www.example.com/pancakes";
const PANCAKES = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "Recipe",
  name: "Pancakes",
  image: "https://www.example.com/p.jpg",
  recipeIngredient: ["1 cup flour", "1 egg"],
  recipeInstructions: [{ "@type": "HowToStep", text: "Mix." }, "Fry."],
});

describe("UrlRecipeImporter.importSharedPage (iOS Shortcut)", () => {
  it("imports from the page's JSON-LD without fetching or using AI", async () => {
    const { importer, quotas, fallback, fetcher } = setup();
    const r = await importer.importSharedPage({ sourceUrl: SOURCE, recipeJson: PANCAKES }, "u1");
    expect(r.title).toBe("Pancakes");
    expect(r.instructions).toHaveLength(2);
    expect(fetcher.fetch).not.toHaveBeenCalled();
    expect(fallback.extract).not.toHaveBeenCalled();
    expect(quotas.used.get(quotaScopes.user("u1"))).toBe(1);
    expect(quotas.used.has(quotaScopes.ai)).toBe(false);
  });

  it("can't break out of the script block with </script> in a value", async () => {
    const { importer } = setup();
    const hostile = JSON.stringify({
      "@type": "Recipe",
      name: "Pie</script><script>alert(1)</script>",
      recipeIngredient: ["1 apple"],
      recipeInstructions: ["Bake."],
    });
    const r = await importer.importSharedPage({ sourceUrl: SOURCE, recipeJson: hostile }, "u1");
    expect(r.ingredients).toHaveLength(1);
    expect(r.instructions).toHaveLength(1);
  });

  it("falls back to AI on the page text when the JSON-LD is unusable", async () => {
    const { importer, quotas, fallback } = setup();
    const r = await importer.importSharedPage(
      { sourceUrl: SOURCE, recipeJson: "{not json", text: "Stew\nbeef\nSimmer for hours." },
      "u1"
    );
    expect(r.title).toBe("Stew");
    expect(fallback.extract).toHaveBeenCalledOnce();
    expect(quotas.used.get(quotaScopes.ai)).toBe(1);
  });

  it("reports no recipe when the JSON-LD is unusable and there's no text", async () => {
    const { importer } = setup();
    await expect(
      importer.importSharedPage({ sourceUrl: SOURCE, recipeJson: "{}" }, "u1")
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

describe("importPageSchema", () => {
  it("needs a web URL and either recipe JSON or enough text", () => {
    expect(importPageSchema.safeParse({ sourceUrl: SOURCE, recipeJson: "{}" }).success).toBe(true);
    expect(importPageSchema.safeParse({ sourceUrl: SOURCE, text: "x".repeat(30) }).success).toBe(
      true
    );
    expect(importPageSchema.safeParse({ sourceUrl: SOURCE, text: "short" }).success).toBe(false);
    expect(importPageSchema.safeParse({ sourceUrl: SOURCE }).success).toBe(false);
    expect(
      importPageSchema.safeParse({ sourceUrl: "javascript:alert(1)", recipeJson: "{}" }).success
    ).toBe(false);
    expect(
      importPageSchema.safeParse({ sourceUrl: SOURCE, recipeJson: "{}", extra: 1 }).success
    ).toBe(false);
  });
});
