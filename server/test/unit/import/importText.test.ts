import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { TooManyRequestsError } from "../../../src/errors/AppError";
import { JsonLdRecipeExtractor } from "../../../src/services/import/JsonLdRecipeExtractor";
import { RecipeNormalizer } from "../../../src/services/import/RecipeNormalizer";
import { PageFetchError, SafeFetcher } from "../../../src/services/import/SafeFetcher";
import type { FetchedPage, QuotaStore } from "../../../src/services/import/types";
import {
  UrlRecipeImporter,
  quotaScopes,
  textToHtml,
} from "../../../src/services/import/UrlRecipeImporter";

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

const PASTED = `Grandma's Stew
2 lb beef
3 carrots
Brown the beef, add carrots, simmer 2 hours.`;

function setup(perUser = 5) {
  const quotas = new FakeQuotas();
  const fallback = {
    name: "fake-llm",
    extract: vi.fn(async (page: FetchedPage) => ({
      title: "Grandma's Stew",
      ingredients: [{ name: "beef" }],
      instructions: [{ text: page.html.includes("simmer") ? "Simmer." : "?" }],
    })),
  };
  const importer = new UrlRecipeImporter({
    fetcher: { fetch: vi.fn() },
    structured: new JsonLdRecipeExtractor(),
    fallback,
    normalizer: new RecipeNormalizer(),
    quotas,
    limits: { perUserDaily: perUser, aiGlobalDaily: 5, aiPerUserHourly: 5 },
  });
  return { importer, quotas, fallback };
}

describe("importText (pasted recipes)", () => {
  it("sends pasted text to the AI extractor and counts against both quotas", async () => {
    const { importer, quotas, fallback } = setup();
    const r = await importer.importText(PASTED, "u1");
    expect(r.title).toBe("Grandma's Stew");
    expect(fallback.extract).toHaveBeenCalledOnce();
    expect(quotas.used.get(quotaScopes.user("u1"))).toBe(1);
    expect(quotas.used.get(quotaScopes.ai)).toBe(1);
  });

  it("respects the per-user daily import cap", async () => {
    const { importer } = setup(0);
    await expect(importer.importText(PASTED, "u1")).rejects.toBeInstanceOf(TooManyRequestsError);
  });

  it("wraps text as escaped HTML with the first line as the title", () => {
    const html = textToHtml("  \n<b>Soup</b>\n1 & 2 < 3");
    expect(html).toContain("<title>&lt;b&gt;Soup&lt;/b&gt;</title>");
    expect(html).toContain("<p>1 &amp; 2 &lt; 3</p>");
    expect(html).not.toContain("<b>");
  });
});

describe("SafeFetcher: sites refusing automated access", () => {
  let server: http.Server;
  let port: number;
  beforeAll(async () => {
    server = http.createServer((_req, res) => {
      res.writeHead(403, { "content-type": "text/html" });
      res.end("blocked");
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  it("maps a 403 to a SITE_BLOCKED error the client can act on", async () => {
    // Loopback is normally refused (SSRF guard); this test reaches the fake site only by
    // stubbing the address check, so the status handling itself is what's exercised.
    const fetcher = new SafeFetcher({ userAgent: "test" });
    const guard = SafeFetcher as unknown as { validateUrl: (u: string | URL) => URL };
    const original = guard.validateUrl;
    guard.validateUrl = (u) => new URL(u);
    const internals = fetcher as unknown as { request: (u: URL, s: AbortSignal) => unknown };
    const originalRequest = internals.request.bind(fetcher);
    internals.request = (u, s) =>
      new Promise((resolve, reject) => {
        void originalRequest;
        http.get(u, { signal: s }, resolve).on("error", reject);
      });
    try {
      const err = await fetcher.fetch(`http://127.0.0.1:${port}/r`).catch((e) => e);
      expect(err).toBeInstanceOf(PageFetchError);
      expect(err.reason).toBe("site_blocked");
      expect(err.code).toBe("SITE_BLOCKED");
    } finally {
      guard.validateUrl = original;
    }
  });
});
