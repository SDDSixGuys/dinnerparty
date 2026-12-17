import { ConverseCommand, ThrottlingException } from "@aws-sdk/client-bedrock-runtime";
import { describe, expect, it, vi } from "vitest";
import {
  ServiceUnavailableError,
  TooManyRequestsError,
  ValidationError,
} from "../../../src/errors/AppError";
import {
  MAX_SCAN_PAGE_BYTES,
  MAX_SCAN_PAGES,
  MAX_SCAN_TOTAL_BYTES,
  SCAN_BODY_LIMIT_BYTES,
  importScannedPdfSchema,
} from "../../../src/schemas/recipe.schema";
import { BedrockRecipeExtractor } from "../../../src/services/import/BedrockRecipeExtractor";
import { JsonLdRecipeExtractor } from "../../../src/services/import/JsonLdRecipeExtractor";
import { MockRecipeExtractor } from "../../../src/services/import/MockRecipeExtractor";
import { RecipeNormalizer } from "../../../src/services/import/RecipeNormalizer";
import {
  AiUnavailableError,
  type PageImage,
  type QuotaStore,
  type RawRecipe,
  type RecipeExtractor,
} from "../../../src/services/import/types";
import { UrlRecipeImporter, quotaScopes } from "../../../src/services/import/UrlRecipeImporter";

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

const JPEG_HEAD = [0xff, 0xd8, 0xff, 0xe0];
const jpeg = (size = 64) => {
  const b = new Uint8Array(size);
  b.set(JPEG_HEAD);
  return b;
};
const PAGE: PageImage = { format: "jpeg", bytes: jpeg() };
const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64");

const SOUP: RawRecipe = {
  title: "Tomato Soup",
  ingredients: [{ name: "tomatoes" }],
  instructions: [{ text: "Simmer." }],
};

const NOW = new Date("2026-12-17T18:20:00Z");

function setup(opts: {
  fallback?: RecipeExtractor | null;
  perUser?: number;
  aiGlobal?: number;
  aiHourly?: number;
}) {
  const quotas = new FakeQuotas();
  const fallback =
    opts.fallback === undefined
      ? {
          name: "fake-vision",
          extract: vi.fn(async () => null),
          extractFromImages: vi.fn(async (_pages: PageImage[]) => SOUP),
        }
      : opts.fallback;
  const importer = new UrlRecipeImporter({
    fetcher: { fetch: vi.fn() },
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

const userScope = quotaScopes.user("u1");

describe("UrlRecipeImporter.importScannedPages", () => {
  it("reads the pages with the vision extractor and charges both quotas", async () => {
    const { importer, quotas, fallback } = setup({});
    const recipe = await importer.importScannedPages([PAGE, PAGE], "u1");
    expect(recipe.title).toBe("Tomato Soup");
    expect(recipe.imageUrl).toBeUndefined();
    expect(fallback?.extractFromImages).toHaveBeenCalledWith([PAGE, PAGE]);
    expect(quotas.used.get(userScope)).toBe(1);
    expect(quotas.used.get(quotaScopes.ai)).toBe(1);
  });

  it("respects the per-user daily cap before any AI call", async () => {
    const { importer, fallback } = setup({ perUser: 0 });
    await expect(importer.importScannedPages([PAGE], "u1")).rejects.toBeInstanceOf(
      TooManyRequestsError
    );
    expect(fallback?.extractFromImages).not.toHaveBeenCalled();
  });

  it("refunds the user when the global AI cap is exhausted", async () => {
    const { importer, quotas } = setup({ aiGlobal: 0 });
    await expect(importer.importScannedPages([PAGE], "u1")).rejects.toBeInstanceOf(
      ServiceUnavailableError
    );
    expect(quotas.used.get(userScope)).toBe(0);
  });

  it("keeps both units when the model ran but found no recipe", async () => {
    const fallback = {
      name: "fake-vision",
      extract: vi.fn(async () => null),
      extractFromImages: vi.fn(async () => null),
    };
    const { importer, quotas } = setup({ fallback });
    await expect(importer.importScannedPages([PAGE], "u1")).rejects.toThrow(/recipe in that PDF/);
    expect(quotas.used.get(userScope)).toBe(1);
    expect(quotas.used.get(quotaScopes.ai)).toBe(1);
  });

  it("refunds both units when Bedrock provably rejected the call", async () => {
    const fallback = {
      name: "fake-vision",
      extract: vi.fn(async () => null),
      extractFromImages: vi.fn(async () => {
        throw new AiUnavailableError("busy", false);
      }),
    };
    const { importer, quotas } = setup({ fallback });
    await expect(importer.importScannedPages([PAGE], "u1")).rejects.toBeInstanceOf(
      AiUnavailableError
    );
    expect(quotas.used.get(userScope)).toBe(0);
    expect(quotas.used.get(quotaScopes.ai)).toBe(0);
  });

  it("keeps both units when the call may have been billed", async () => {
    const fallback = {
      name: "fake-vision",
      extract: vi.fn(async () => null),
      extractFromImages: vi.fn(async () => {
        throw new AiUnavailableError("timeout", true);
      }),
    };
    const { importer, quotas } = setup({ fallback });
    await expect(importer.importScannedPages([PAGE], "u1")).rejects.toBeInstanceOf(
      AiUnavailableError
    );
    expect(quotas.used.get(userScope)).toBe(1);
    expect(quotas.used.get(quotaScopes.ai)).toBe(1);
  });

  it("explains when AI import is off or the extractor can't see images", async () => {
    for (const fallback of [null, { name: "text-only", extract: vi.fn(async () => null) }]) {
      const { importer, quotas } = setup({ fallback });
      const err = await importer.importScannedPages([PAGE], "u1").catch((e) => e);
      expect(err).toBeInstanceOf(ValidationError);
      expect(err.message).toMatch(/pasting/i);
      expect(quotas.used.get(quotaScopes.ai)).toBeUndefined();
    }
  });

  it("works end to end with the mock extractor (local dev)", async () => {
    const { importer } = setup({ fallback: new MockRecipeExtractor() });
    const recipe = await importer.importScannedPages([PAGE], "u1");
    expect(recipe.title).toMatch(/mock/i);
    expect(recipe.ingredients.length).toBeGreaterThan(0);
  });
});

describe("importScannedPdfSchema", () => {
  it("decodes base64 JPEG pages into in-memory page images", () => {
    const parsed = importScannedPdfSchema.parse({ pages: [b64(jpeg(10))] });
    expect(parsed.pages).toHaveLength(1);
    expect(parsed.pages[0].format).toBe("jpeg");
    expect(Array.from(parsed.pages[0].bytes.slice(0, 4))).toEqual(JPEG_HEAD);
  });

  it("rejects non-JPEG content, including a raw PDF", () => {
    const pdf = Buffer.from("%PDF-1.7\n%âãÏÓ\n1 0 obj", "latin1");
    const png = Buffer.from("\x89PNG\r\n\x1a\n0000", "latin1");
    for (const bytes of [pdf, png]) {
      const r = importScannedPdfSchema.safeParse({ pages: [bytes.toString("base64")] });
      expect(r.success).toBe(false);
    }
  });

  it("rejects malformed base64, empty, too many, oversized pages and unknown fields", () => {
    const bad = [
      { pages: ["not base64!!"] },
      { pages: [] },
      { pages: [""] },
      { pages: Array.from({ length: MAX_SCAN_PAGES + 1 }, () => b64(jpeg())) },
      { pages: [b64(jpeg(MAX_SCAN_PAGE_BYTES + 1))] },
      { pages: [b64(jpeg())], fileName: "x.pdf" },
    ];
    for (const body of bad) expect(importScannedPdfSchema.safeParse(body).success).toBe(false);
  });

  it("caps the combined size of all pages", () => {
    const n = Math.floor(MAX_SCAN_TOTAL_BYTES / MAX_SCAN_PAGE_BYTES) + 1;
    expect(n).toBeLessThanOrEqual(MAX_SCAN_PAGES);
    const pages = Array.from({ length: n }, () => b64(jpeg(MAX_SCAN_PAGE_BYTES)));
    const r = importScannedPdfSchema.safeParse({ pages });
    expect(r.success).toBe(false);
  });

  it("sizes the body limit for the largest valid payload, under Lambda's 6 MB", () => {
    const largest = JSON.stringify({
      pages: Array.from({ length: 3 }, () => b64(jpeg(MAX_SCAN_PAGE_BYTES))),
    });
    expect(largest.length).toBeLessThanOrEqual(SCAN_BODY_LIMIT_BYTES);
    expect(SCAN_BODY_LIMIT_BYTES).toBeLessThan(5 * 1024 * 1024);
  });
});

describe("BedrockRecipeExtractor.extractFromImages", () => {
  const ok = {
    stopReason: "tool_use",
    usage: { inputTokens: 3000, outputTokens: 200 },
    output: {
      message: {
        role: "assistant",
        content: [{ toolUse: { toolUseId: "1", name: "save_recipe", input: SOUP } }],
      },
    },
  };

  it("sends the pages as image blocks before the instruction, with the forced tool", async () => {
    const client = { send: vi.fn(async () => ok) };
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const extractor = new BedrockRecipeExtractor(client, { modelId: "m" });
    expect(await extractor.extractFromImages([PAGE, PAGE])).toEqual(SOUP);

    const req = (client.send.mock.calls[0] as unknown as [ConverseCommand])[0].input;
    const content = req.messages?.[0].content ?? [];
    expect(content).toHaveLength(3);
    expect(content[0].image?.format).toBe("jpeg");
    expect(content[0].image?.source?.bytes).toBe(PAGE.bytes);
    expect(content[2].text).toMatch(/2 images are pages/);
    expect(req.toolConfig?.toolChoice).toEqual({ tool: { name: "save_recipe" } });
    expect(req.inferenceConfig?.maxTokens).toBe(2500);

    // Only usage metadata is logged, never the image bytes.
    expect(JSON.stringify(info.mock.calls)).not.toContain("255,216");
    info.mockRestore();
  });

  it("maps throttling to an unbilled error so quota is refunded", async () => {
    const client = {
      send: vi.fn(async () => {
        throw new ThrottlingException({ message: "slow down", $metadata: {} });
      }),
    };
    vi.spyOn(console, "error").mockImplementation(() => {});
    const extractor = new BedrockRecipeExtractor(client, { modelId: "m" });
    const err = await extractor.extractFromImages([PAGE]).catch((e) => e);
    expect(err).toBeInstanceOf(AiUnavailableError);
    expect(err.billed).toBe(false);
  });
});
