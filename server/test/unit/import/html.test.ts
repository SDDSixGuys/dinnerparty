import { describe, expect, it } from "vitest";
import {
  cleanText,
  extractJsonLdBlocks,
  extractMeta,
  extractReadableText,
  extractTitle,
} from "../../../src/services/import/html";
import { parseDurationMinutes } from "../../../src/services/import/JsonLdRecipeExtractor";
import { parseIngredient } from "../../../src/services/import/ingredientParser";

describe("html helpers", () => {
  it("extracts title, meta, JSON-LD blocks and readable text", () => {
    const html = `<html><head><title>Soup &amp; Bread</title>
<meta content="https://x.test/a.jpg" property="og:image">
<script type="application/ld+json">{"a":1}</script><script>var x;</script>
<script type='application/ld+json'>{"b":2}</script></head>
<body><nav>Menu</nav><!-- hidden --><main><h1>Soup</h1><ul><li>Salt</li></ul></main></body></html>`;
    expect(extractTitle(html)).toBe("Soup & Bread");
    expect(extractMeta(html, "og:image")).toBe("https://x.test/a.jpg");
    expect(extractJsonLdBlocks(html)).toEqual(['{"a":1}', '{"b":2}']);
    const text = extractReadableText(html, 1000);
    expect(text).toContain("Soup");
    expect(text).toContain("- Salt");
    expect(text).not.toMatch(/Menu|hidden|var x/);
  });

  // Pages are attacker-controlled and up to 3 MB. Each of these took seconds to minutes
  // (quadratic regex backtracking) before the helpers were made linear.
  const MB = 1_000_000;
  const hostile: Array<[string, () => unknown]> = [
    ["unclosed '<' runs", () => cleanText("<".repeat(MB))],
    ["unclosed <meta", () => extractMeta("<meta ".repeat(MB / 6), "og:image")],
    ["unclosed <title", () => extractTitle("<title>".repeat(MB / 7))],
    [
      "unclosed JSON-LD scripts",
      () => extractJsonLdBlocks('<script type="application/ld+json">'.repeat(MB / 36)),
    ],
    ["unclosed <script", () => extractReadableText("<script ".repeat(MB / 8), 24_000)],
    ["unclosed comments", () => extractReadableText("<!--".repeat(MB / 4), 24_000)],
    ["many <body", () => extractReadableText("<body>".repeat(MB / 6), 24_000)],
    ["unclosed <li", () => extractReadableText("<li".repeat(MB / 3), 24_000)],
    ["long digit durations", () => parseDurationMinutes("1".repeat(MB))],
    ["ingredient with unclosed parens", () => parseIngredient(`1 cup ${"(".repeat(MB)}`)],
  ];
  it.each(hostile)("stays fast on hostile input: %s", (_name, run) => {
    const start = performance.now();
    run();
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
