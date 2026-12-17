import { describe, expect, it } from "vitest";
import { parseSharedPage } from "./sharedPage";

const hash = (params: Record<string, string>) => `#${new URLSearchParams(params).toString()}`;

describe("parseSharedPage", () => {
  it("reads the URL, recipe JSON and its name", () => {
    const recipe = JSON.stringify({ "@type": "Recipe", name: " Pancakes " });
    const page = parseSharedPage(hash({ url: "https://www.example.com/p", recipe }));
    expect(page).toEqual({
      sourceUrl: "https://www.example.com/p",
      recipeJson: recipe,
      text: undefined,
      title: "Pancakes",
      host: "example.com",
    });
  });

  it("accepts page text instead of JSON-LD", () => {
    const page = parseSharedPage(hash({ url: "https://example.com/p", text: "  Stew\nbeef  " }));
    expect(page?.text).toBe("Stew\nbeef");
    expect(page?.title).toBeUndefined();
  });

  it("rejects missing or non-web URLs and empty payloads", () => {
    expect(parseSharedPage("")).toBeNull();
    expect(parseSharedPage(hash({ recipe: "{}" }))).toBeNull();
    expect(parseSharedPage(hash({ url: "javascript:alert(1)", recipe: "{}" }))).toBeNull();
    expect(parseSharedPage(hash({ url: "not a url", recipe: "{}" }))).toBeNull();
    expect(parseSharedPage(hash({ url: "https://example.com/p" }))).toBeNull();
  });

  it("tolerates broken JSON (the server decides) and caps sizes", () => {
    const page = parseSharedPage(hash({ url: "https://example.com", recipe: "{oops" }));
    expect(page?.recipeJson).toBe("{oops");
    const long = parseSharedPage(hash({ url: "https://example.com", text: "x".repeat(30_000) }));
    expect(long?.text).toHaveLength(20_000);
  });
});
