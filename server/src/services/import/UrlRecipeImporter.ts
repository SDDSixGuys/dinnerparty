import {
  AppError,
  ServiceUnavailableError,
  TooManyRequestsError,
  ValidationError,
} from "../../errors/AppError";
import { extractMeta } from "./html";
import type { ImportedRecipe, RecipeImporter, SharedPage } from "./RecipeImporter";
import { RecipeNormalizer } from "./RecipeNormalizer";
import {
  AiUnavailableError,
  type FetchedPage,
  type PageFetcher,
  type PageImage,
  type QuotaStore,
  type RawRecipe,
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
  limits: { perUserDaily: number; aiGlobalDaily: number; aiPerUserHourly: number };
  /** Injectable for tests; the hourly AI window is the current UTC clock hour. */
  now?: () => Date;
}

const NO_RECIPE = "We couldn't find a recipe on that page";
const NO_RECIPE_IN_SCAN = "We couldn't find a recipe in that PDF";
const AI_CAP_PAGE =
  "This page doesn't include structured recipe data, and our AI importer has reached its " +
  "limit for today. Please try again tomorrow or add the recipe manually.";
const AI_CAP_SCAN =
  "Our AI recipe reader has reached its limit for today. Please try again tomorrow, or paste " +
  "the recipe text instead.";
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
  /** QuotaRepository buckets by day; the hour in the scope narrows it to one clock hour. */
  aiUserHour: (userId: string, now: Date) =>
    `import#ai#user#${userId}#${now.toISOString().slice(0, 13)}`,
};

/** Whole minutes until the next UTC clock hour, when the hourly AI allowance resets. */
export function minutesUntilNextHour(now: Date): number {
  return Math.max(1, Math.ceil((3_600_000 - (now.getTime() % 3_600_000)) / 60_000));
}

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
 *    happened: hourly AI allowance used up, AI capacity exhausted, Bedrock rejected the call, or an internal error before
 *    any AI call.
 */
export class UrlRecipeImporter implements RecipeImporter {
  constructor(private readonly deps: UrlRecipeImporterDeps) {}

  async import(url: string, userId: string): Promise<ImportedRecipe> {
    return this.withUserQuota(userId, () => this.run(url, userId));
  }

  /**
   * Pasted text has no structured data, so it always goes to the AI fallback (and its global
   * daily cap). The text is wrapped as a minimal HTML page so every extractor works unchanged.
   */
  async importText(text: string, userId: string, sourceUrl?: string): Promise<ImportedRecipe> {
    const page: FetchedPage = { url: sourceUrl ?? PASTED_BASE_URL, html: textToHtml(text) };
    return this.withUserQuota(userId, () => this.runFallback(page, userId));
  }

  /**
   * Scanned PDFs (no text layer): the client renders a few pages to JPEG and the vision model
   * reads them. Same per-user and global AI quotas and refund policy as every other AI import.
   * The images live only in this call's memory; nothing about them is stored or logged.
   */
  async importScannedPages(pages: PageImage[], userId: string): Promise<ImportedRecipe> {
    return this.withUserQuota(userId, async () => {
      const readImages = this.deps.fallback?.extractFromImages?.bind(this.deps.fallback);
      if (!readImages) {
        throw new ValidationError(
          "We couldn't read any text in that PDF. Try copying the recipe text and pasting it instead."
        );
      }
      const recipe = await this.runPaid(userId, AI_CAP_SCAN, async () => {
        const raw = await readImages(pages);
        return raw ? this.normalizeUsable(raw, PASTED_BASE_URL) : null;
      });
      if (!recipe) throw new ValidationError(NO_RECIPE_IN_SCAN);
      return recipe;
    });
  }

  /**
   * The iOS Shortcut sends the page's Recipe JSON-LD (free, no AI) and/or its visible text
   * (AI fallback). Nothing is fetched: the user's own browser already loaded the page.
   */
  async importSharedPage(page: SharedPage, userId: string): Promise<ImportedRecipe> {
    return this.withUserQuota(userId, async () => {
      if (page.recipeJson) {
        // Inside a <script>, "<" could end the block early; \u003c is the same JSON value.
        const json = page.recipeJson.replace(/</g, "\\u003c");
        const html = `<html><head><script type="application/ld+json">${json}</script></head></html>`;
        const recipe = await this.tryExtract(this.deps.structured, { url: page.sourceUrl, html });
        if (recipe) return recipe;
      }
      if (page.text) {
        return this.runFallback({ url: page.sourceUrl, html: textToHtml(page.text) }, userId);
      }
      throw new ValidationError(NO_RECIPE);
    });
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
      // Hitting a cap (the hourly AI allowance or the global AI budget) isn't the user's fault.
      const capped = err instanceof ServiceUnavailableError || err instanceof TooManyRequestsError;
      const userAtFault = err instanceof AppError && !capped;
      const billed = err instanceof AiUnavailableError && err.billed;
      if (!userAtFault && !billed) await this.safeRefund(userScope);
      if (err instanceof AppError) throw err;
      console.error("recipe import failed unexpectedly", err);
      throw new ServiceUnavailableError(
        "Something went wrong importing that recipe. Please try again."
      );
    }
  }

  private async run(url: string, userId: string): Promise<ImportedRecipe> {
    const { fetcher, structured } = this.deps;
    const page = await fetcher.fetch(url);

    const fromStructured = await this.tryExtract(structured, page);
    if (fromStructured) return fromStructured;
    return this.runFallback(page, userId);
  }

  /** Normalised result if the extractor found something worth saving, else null. */
  private async tryExtract(
    extractor: RecipeExtractor,
    page: FetchedPage
  ): Promise<ImportedRecipe | null> {
    const raw = await extractor.extract(page);
    if (!raw) return null;
    if (raw.imageUrl === undefined) raw.imageUrl = extractMeta(page.html, "og:image");
    return this.normalizeUsable(raw, page.url);
  }

  private normalizeUsable(raw: RawRecipe, baseUrl: string): ImportedRecipe | null {
    try {
      const recipe = this.deps.normalizer.normalize(raw, baseUrl);
      return RecipeNormalizer.isUsable(recipe) ? recipe : null;
    } catch (err) {
      if (err instanceof ValidationError) return null;
      throw err;
    }
  }

  private async runFallback(page: FetchedPage, userId: string): Promise<ImportedRecipe> {
    const { fallback } = this.deps;
    if (!fallback) throw new ValidationError(NO_RECIPE);
    const recipe = await this.runPaid(userId, AI_CAP_PAGE, () => this.tryExtract(fallback, page));
    if (!recipe) throw new ValidationError(NO_RECIPE);
    return recipe;
  }

  /**
   * Runs one paid AI call under the user's hourly AI allowance and the global daily AI cap,
   * refunding both only for provably unbilled failures. The hourly allowance stops one account
   * from draining the shared daily cap for everyone.
   */
  private async runPaid(
    userId: string,
    capMessage: string,
    call: () => Promise<ImportedRecipe | null>
  ): Promise<ImportedRecipe | null> {
    const { quotas, limits } = this.deps;
    const now = this.deps.now?.() ?? new Date();
    const hourScope = quotaScopes.aiUserHour(userId, now);
    // Consumed right before the paid call so pages with JSON-LD never touch the AI budget.
    if (!(await quotas.tryConsume(hourScope, limits.aiPerUserHourly))) {
      const minutes = minutesUntilNextHour(now);
      throw new TooManyRequestsError(
        `You've used your ${limits.aiPerUserHourly} AI imports for this hour. AI import will be ` +
          `available again in ${minutes} minute${minutes === 1 ? "" : "s"}. Links from most ` +
          "recipe sites don't need AI and still import normally."
      );
    }
    if (!(await quotas.tryConsume(quotaScopes.ai, limits.aiGlobalDaily))) {
      await this.safeRefund(hourScope);
      throw new ServiceUnavailableError(capMessage);
    }

    try {
      return await call();
    } catch (err) {
      // Refund only when the provider provably didn't run the model. Anything else (timeouts,
      // unknown errors, failures after a response) may have cost money, so the unit is kept.
      if (err instanceof AiUnavailableError && !err.billed) {
        await this.safeRefund(quotaScopes.ai);
        await this.safeRefund(hourScope);
        throw err;
      }
      if (err instanceof AppError) throw err;
      console.error("recipe import: AI extraction failed unexpectedly", err);
      throw new AiUnavailableError(
        "Something went wrong importing that recipe. Please try again later.",
        true
      );
    }
  }

  private async safeRefund(scope: string): Promise<void> {
    try {
      await this.deps.quotas.refund(scope);
    } catch (err) {
      console.error("recipe import: quota refund failed", { scope, err });
    }
  }
}
