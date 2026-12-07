import {
  AppError,
  ServiceUnavailableError,
  TooManyRequestsError,
  ValidationError,
} from "../../errors/AppError";
import { extractMeta } from "./html";
import type { ImportedRecipe, RecipeImporter } from "./RecipeImporter";
import { RecipeNormalizer } from "./RecipeNormalizer";
import {
  AiUnavailableError,
  type FetchedPage,
  type PageFetcher,
  type QuotaStore,
  type RecipeExtractor,
} from "./types";

export interface UrlRecipeImporterDeps {
  fetcher: PageFetcher;
  /** Free, deterministic extractor tried first (JSON-LD). */
  structured: RecipeExtractor;
  /** Paid fallback (Bedrock / mock), or null when AI import is disabled. */
  fallback: RecipeExtractor | null;
  normalizer: RecipeNormalizer;
  quotas: QuotaStore;
  limits: { perUserDaily: number; aiGlobalDaily: number };
}

const NO_RECIPE = "We couldn't find a recipe on that page";
/** Base URL for pasted text with no source link (used only to resolve relative image URLs). */
const PASTED_BASE_URL = "https://pasted.invalid/";

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Wraps pasted text as a page: first non-empty line as the title, line breaks preserved. */
export function textToHtml(text: string): string {
  const title =
    text
      .split("\n")
      .find((l) => l.trim())
      ?.trim()
      .slice(0, 200) ?? "";
  const body = text
    .split("\n")
    .map((l) => `<p>${escapeHtml(l)}</p>`)
    .join("");
  return `<html><head><title>${escapeHtml(title)}</title></head><body><main>${body}</main></body></html>`;
}

export const quotaScopes = {
  user: (userId: string) => `import#user#${userId}`,
  ai: "import#ai#global",
};

/**
 * Fetch -> structured extraction -> (optional) LLM fallback -> normalise, with durable daily
 * quotas so a single user, or everyone together, can't run up the Bedrock bill.
 *
 * Refund policy for the per-user unit:
 *  - kept when the user's URL is the problem (blocked address, 404, not HTML, no recipe) —
 *    the cap also limits how hard anyone can use us as a page-fetching proxy;
 *  - kept when Bedrock produced output, since that cost real money;
 *  - kept when the Bedrock call may have been billed (timeouts, unknown failures), so a page
 *    crafted to make the model fail can't be retried for free;
 *  - refunded when we fail for reasons outside the user's control and nothing billable
 *    happened: AI capacity exhausted, Bedrock rejected the call, or an internal error before
 *    any AI call.
 */
export class UrlRecipeImporter implements RecipeImporter {
  constructor(private readonly deps: UrlRecipeImporterDeps) {}

  async import(url: string, userId: string): Promise<ImportedRecipe> {
    return this.withUserQuota(userId, () => this.run(url));
  }

  /**
   * Pasted text has no structured data, so it always goes to the AI fallback (and its global
   * daily cap). The text is wrapped as a minimal HTML page so every extractor works unchanged.
   */
  async importText(text: string, userId: string, sourceUrl?: string): Promise<ImportedRecipe> {
    const page: FetchedPage = { url: sourceUrl ?? PASTED_BASE_URL, html: textToHtml(text) };
    return this.withUserQuota(userId, () => this.runFallback(page));
  }

  private async withUserQuota(
    userId: string,
    work: () => Promise<ImportedRecipe>
  ): Promise<ImportedRecipe> {
    const { quotas, limits } = this.deps;
    const userScope = quotaScopes.user(userId);
    if (!(await quotas.tryConsume(userScope, limits.perUserDaily))) {
      throw new TooManyRequestsError(
        "You've reached today's import limit. You can still add recipes manually, or try again tomorrow."
      );
    }

    try {
      return await work();
    } catch (err) {
      const userAtFault = err instanceof AppError && !(err instanceof ServiceUnavailableError);
      const billed = err instanceof AiUnavailableError && err.billed;
      if (!userAtFault && !billed) await this.safeRefund(userScope);
      if (err instanceof AppError) throw err;
      console.error("recipe import failed unexpectedly", err);
      throw new ServiceUnavailableError(
        "Something went wrong importing that recipe. Please try again."
      );
    }
  }

  private async run(url: string): Promise<ImportedRecipe> {
    const { fetcher, structured } = this.deps;
    const page = await fetcher.fetch(url);

    const fromStructured = await this.tryExtract(structured, page);
    if (fromStructured) return fromStructured;
    return this.runFallback(page);
  }

  /** Normalised result if the extractor found something worth saving, else null. */
  private async tryExtract(
    extractor: RecipeExtractor,
    page: FetchedPage
  ): Promise<ImportedRecipe | null> {
    const raw = await extractor.extract(page);
    if (!raw) return null;
    if (raw.imageUrl === undefined) raw.imageUrl = extractMeta(page.html, "og:image");
    try {
      const recipe = this.deps.normalizer.normalize(raw, page.url);
      return RecipeNormalizer.isUsable(recipe) ? recipe : null;
    } catch (err) {
      if (err instanceof ValidationError) return null;
      throw err;
    }
  }

  private async runFallback(page: FetchedPage): Promise<ImportedRecipe> {
    const { fallback, quotas, limits } = this.deps;
    if (!fallback) throw new ValidationError(NO_RECIPE);

    // Consumed right before the paid call so pages with JSON-LD never touch the AI budget.
    if (!(await quotas.tryConsume(quotaScopes.ai, limits.aiGlobalDaily))) {
      throw new ServiceUnavailableError(
        "This page doesn't include structured recipe data, and our AI importer has reached its " +
          "limit for today. Please try again tomorrow or add the recipe manually."
      );
    }

    let recipe: ImportedRecipe | null;
    try {
      recipe = await this.tryExtract(fallback, page);
    } catch (err) {
      // Refund only when the provider provably didn't run the model. Anything else (timeouts,
      // unknown errors, failures after a response) may have cost money, so the unit is kept.
      if (err instanceof AiUnavailableError && !err.billed) {
        await this.safeRefund(quotaScopes.ai);
        throw err;
      }
      if (err instanceof AppError) throw err;
      console.error("recipe import: AI extraction failed unexpectedly", err);
      throw new AiUnavailableError(
        "Something went wrong importing that recipe. Please try again later.",
        true
      );
    }
    if (!recipe) throw new ValidationError(NO_RECIPE);
    return recipe;
  }

  private async safeRefund(scope: string): Promise<void> {
    try {
      await this.deps.quotas.refund(scope);
    } catch (err) {
      console.error("recipe import: quota refund failed", { scope, err });
    }
  }
}
