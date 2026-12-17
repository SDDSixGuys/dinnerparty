import { describe, expect, it, vi } from "vitest";
import {
  ServiceUnavailableError,
  TooManyRequestsError,
  ValidationError,
} from "../../../src/errors/AppError";
import { JsonLdRecipeExtractor } from "../../../src/services/import/JsonLdRecipeExtractor";
import { RecipeNormalizer } from "../../../src/services/import/RecipeNormalizer";
import { PageFetchError } from "../../../src/services/import/SafeFetcher";
import {
  AiUnavailableError,
  type FetchedPage,
  type PageFetcher,
  type QuotaStore,
  type RawRecipe,
  type RecipeExtractor,
} from "../../../src/services/import/types";
import { UrlRecipeImporter, quotaScopes } from "../../../src/services/import/UrlRecipeImporter";

class FakeQuotas implements QuotaStore {
  used = new Map<string, number>();
  refunds: string[] = [];
  async tryConsume(scope: string, limit: number) {
    const n = this.used.get(scope) ?? 0;
    if (n >= limit) return false;
    this.used.set(scope, n + 1);
    return true;
  }
  async refund(scope: string) {
    this.refunds.push(scope);
    this.used.set(scope, Math.max(0, (this.used.get(scope) ?? 0) - 1));
  }
}

const JSON_LD_PAGE = `<html><head><title>Pancakes | Site</title>
<script type="application/ld+json">{"@type":"Recipe","name":"Pancakes","recipeIngredient":["1 cup flour"],"recipeInstructions":["Mix.","Fry."]}</script>
</head><body></body></html>`;
const PLAIN_PAGE = `<html><head><title>Grandma's Stew</title><meta property="og:image" content="/stew.jpg"></head><body><article>Stew...</article></body></html>`;

const fetcherFor = (html: string): PageFetcher => ({
  fetch: vi.fn(async (url: string): Promise<FetchedPage> => ({ url, html })),
});

const llm = (impl: (p: FetchedPage) => Promise<RawRecipe | null>) => ({
  name: "fake-llm",
  extract: vi.fn(impl),
});

const STEW: RawRecipe = {
  title: "Stew",
  ingredients: [{ name: "beef" }],
  instructions: [{ text: "Simmer." }],
};

const NOW = new Date("2026-12-17T18:20:00Z");

function setup(opts: {
  html?: string;
  fetcher?: PageFetcher;
  fallback?: RecipeExtractor | null;
  perUser?: number;
  aiGlobal?: number;
  aiHourly?: number;
}) {
  const quotas = new FakeQuotas();
  const fallback = opts.fallback === undefined ? llm(async () => STEW) : opts.fallback;
  const importer = new UrlRecipeImporter({
    fetcher: opts.fetcher ?? fetcherFor(opts.html ?? JSON_LD_PAGE),
    structured: new JsonLdRecipeExtractor(),
    fallback,
    normalizer: new RecipeNormalizer(),
    quotas,
    limits: {
      perUserDaily: opts.perUser ?? 5,
      aiGlobalDaily: opts.aiGlobal ?? 5,
      aiPerUserHourly: opts.aiHourly ?? 5,
    },
    now: () => NOW,
  });
  return { importer, quotas, fallback };
}

const URL = "https://example.com/r";
const userScope = quotaScopes.user("u1");
const hourScope = quotaScopes.aiUserHour("u1", NOW);

describe("UrlRecipeImporter", () => {
  it("uses JSON-LD without calling the LLM or touching the AI quota", async () => {
    const { importer, quotas, fallback } = setup({});
    const r = await importer.import(URL, "u1");
    expect(r.title).toBe("Pancakes");
    expect(r.instructions).toHaveLength(2);
    expect(fallback?.extract).not.toHaveBeenCalled();
    expect(quotas.used.get(userScope)).toBe(1);
    expect(quotas.used.has(quotaScopes.ai)).toBe(false);
  });

  it("falls back to the LLM, consumes one AI unit and fills the image from og:image", async () => {
    const { importer, quotas, fallback } = setup({ html: PLAIN_PAGE });
    const r = await importer.import(URL, "u1");
    expect(r.title).toBe("Stew");
    expect(r.imageUrl).toBe("https://example.com/stew.jpg");
    expect(fallback?.extract).toHaveBeenCalledOnce();
    expect(quotas.used.get(quotaScopes.ai)).toBe(1);
    expect(quotas.used.get(userScope)).toBe(1);
    expect(quotas.refunds).toEqual([]);
  });

  it("rejects with 429 once the per-user daily cap is used up, before fetching", async () => {
    const fetcher = fetcherFor(JSON_LD_PAGE);
    const { importer } = setup({ fetcher, perUser: 1 });
    await importer.import(URL, "u1");
    await expect(importer.import(URL, "u1")).rejects.toBeInstanceOf(TooManyRequestsError);
    await expect(importer.import(URL, "u1")).rejects.toThrow(/today's import limit/);
    expect(fetcher.fetch).toHaveBeenCalledTimes(1);
  });

  it("fails gracefully when the global AI cap is exhausted and refunds the user", async () => {
    const { importer, quotas, fallback } = setup({ html: PLAIN_PAGE, aiGlobal: 0 });
    const err = await importer.import(URL, "u1").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ServiceUnavailableError);
    expect((err as Error).message).toMatch(/structured recipe data/);
    expect(fallback?.extract).not.toHaveBeenCalled();
    expect(quotas.refunds.sort()).toEqual([hourScope, userScope].sort());
    expect(quotas.used.get(userScope)).toBe(0);
    expect(quotas.used.get(hourScope)).toBe(0);
  });

  it("refunds both units when Bedrock rejected the call before running the model", async () => {
    const failing = llm(async () => {
      throw new AiUnavailableError("busy", false);
    });
    const { importer, quotas } = setup({ html: PLAIN_PAGE, fallback: failing });
    await expect(importer.import(URL, "u1")).rejects.toBeInstanceOf(ServiceUnavailableError);
    expect(quotas.refunds.sort()).toEqual([quotaScopes.ai, hourScope, userScope].sort());
    expect(quotas.used.get(quotaScopes.ai)).toBe(0);
    expect(quotas.used.get(userScope)).toBe(0);
    expect(quotas.used.get(hourScope)).toBe(0);
  });

  it("caps AI imports per user per hour, says when they reset, and leaves the global cap alone", async () => {
    const { importer, quotas, fallback } = setup({ html: PLAIN_PAGE, aiHourly: 2 });
    await importer.import(URL, "u1");
    await importer.import(URL, "u1");
    const err = await importer.import(URL, "u1").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(TooManyRequestsError);
    // NOW is 18:20 UTC, so the allowance comes back at 19:00.
    expect((err as Error).message).toMatch(/2 AI imports for this hour.*40 minutes/);
    expect(fallback?.extract).toHaveBeenCalledTimes(2);
    expect(quotas.used.get(quotaScopes.ai)).toBe(2);
    // Hitting the hourly cap isn't the user's URL's fault, so the daily unit comes back.
    expect(quotas.used.get(userScope)).toBe(2);
  });

  it("doesn't count JSON-LD imports against the hourly AI allowance", async () => {
    const { importer, quotas } = setup({ aiHourly: 1 });
    await importer.import(URL, "u1");
    await importer.import(URL, "u1");
    expect(quotas.used.has(hourScope)).toBe(false);
  });

  it("keeps both units when the LLM call may have been billed (e.g. timed out)", async () => {
    const failing = llm(async () => {
      throw new AiUnavailableError("too slow", true);
    });
    const { importer, quotas } = setup({ html: PLAIN_PAGE, fallback: failing });
    await expect(importer.import(URL, "u1")).rejects.toBeInstanceOf(ServiceUnavailableError);
    expect(quotas.refunds).toEqual([]);
    expect(quotas.used.get(quotaScopes.ai)).toBe(1);
    expect(quotas.used.get(userScope)).toBe(1);
  });

  it("keeps both units when the fallback fails unexpectedly, and hides the detail", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = llm(async () => {
      throw new Error("socket hang up internal");
    });
    const { importer, quotas } = setup({ html: PLAIN_PAGE, fallback: failing });
    const err = await importer.import(URL, "u1").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ServiceUnavailableError);
    expect((err as Error).message).not.toMatch(/internal/);
    expect(quotas.refunds).toEqual([]);
  });

  it("keeps the AI unit when the model answered that there is no recipe", async () => {
    const { importer, quotas } = setup({ html: PLAIN_PAGE, fallback: llm(async () => null) });
    await expect(importer.import(URL, "u1")).rejects.toThrow(/couldn't find a recipe/);
    expect(quotas.used.get(quotaScopes.ai)).toBe(1);
    expect(quotas.refunds).toEqual([]);
  });

  it("with AI disabled, reports no recipe without consuming AI quota", async () => {
    const { importer, quotas } = setup({ html: PLAIN_PAGE, fallback: null });
    const err = await importer.import(URL, "u1").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as Error).message).toMatch(/couldn't find a recipe on that page/);
    expect(quotas.used.has(quotaScopes.ai)).toBe(false);
  });

  it("passes fetch errors through and keeps the user unit", async () => {
    const fetcher: PageFetcher = {
      fetch: async () => {
        throw new PageFetchError("blocked", "That address isn't allowed");
      },
    };
    const { importer, quotas } = setup({ fetcher });
    await expect(importer.import("http://169.254.169.254/", "u1")).rejects.toThrow(
      "That address isn't allowed"
    );
    expect(quotas.used.get(userScope)).toBe(1);
    expect(quotas.refunds).toEqual([]);
  });

  it("hides unexpected internal errors and refunds the user", async () => {
    const fetcher: PageFetcher = {
      fetch: async () => {
        throw new Error("ECONNRESET secret internal detail");
      },
    };
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { importer, quotas } = setup({ fetcher });
    const err = await importer.import(URL, "u1").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ServiceUnavailableError);
    expect((err as Error).message).not.toMatch(/secret/);
    expect(quotas.refunds).toEqual([userScope]);
  });
});
