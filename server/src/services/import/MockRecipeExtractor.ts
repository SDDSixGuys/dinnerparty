import { extractTitle } from "./html";
import type { FetchedPage, PageImage, RawRecipe, RecipeExtractor } from "./types";

const SAMPLE = {
  ingredients: [
    { quantity: 2, unit: "cup", name: "flour" },
    { quantity: 1, name: "egg" },
  ],
  instructions: [{ text: "Mix everything together." }, { text: "Bake until golden." }],
  prepTimeMinutes: 10,
  cookTimeMinutes: 20,
  servings: 4,
};

/**
 * Stand-in for the LLM fallback (AI_PROVIDER=mock) so local dev and tests can exercise the
 * whole import flow, including quotas, without AWS credentials or spend.
 */
export class MockRecipeExtractor implements RecipeExtractor {
  readonly name = "mock";

  async extract(page: FetchedPage): Promise<RawRecipe | null> {
    const title = extractTitle(page.html);
    if (!title) return null;
    return {
      title,
      description: `Imported (mock) from ${new URL(page.url).hostname}`,
      ...SAMPLE,
    };
  }

  async extractFromImages(pages: PageImage[]): Promise<RawRecipe | null> {
    if (pages.length === 0) return null;
    return {
      title: "Scanned recipe (mock)",
      description: `Imported (mock) from ${pages.length} scanned page${pages.length === 1 ? "" : "s"}`,
      ...SAMPLE,
    };
  }
}
