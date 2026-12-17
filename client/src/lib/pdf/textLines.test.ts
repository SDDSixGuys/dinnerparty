import { describe, expect, it } from "vitest";
import {
  hasUsableText,
  joinPdfPages,
  MAX_PDF_TEXT_CHARS,
  pageTextLines,
  type PdfTextItem,
} from "./textLines";

/** A text item at (x, y) with a 10pt font; width approximates 5pt per character. */
const at = (str: string, x: number, y: number, extra: Partial<PdfTextItem> = {}): PdfTextItem => ({
  str,
  transform: [10, 0, 0, 10, x, y],
  width: str.length * 5,
  height: 10,
  ...extra,
});

describe("pageTextLines", () => {
  it("starts a new line when the baseline moves", () => {
    const lines = pageTextLines([
      at("Pancakes", 50, 700),
      at("1 cup flour", 50, 688),
      at("2 eggs", 50, 676),
    ]);
    expect(lines).toEqual(["Pancakes", "1 cup flour", "2 eggs"]);
  });

  it("joins fragments on the same baseline, adding a space only for visible gaps", () => {
    const lines = pageTextLines([
      at("Prep", 50, 700), // ends at x=70
      at("aration", 70, 700), // touching: same word
      at("time:", 115, 700.4), // tiny baseline jitter is still the same line
      at("10", 150, 700),
      at("min", 162, 700),
    ]);
    expect(lines).toEqual(["Preparation time: 10 min"]);
  });

  it("honours explicit end-of-line markers", () => {
    const lines = pageTextLines([at("Serves 4", 50, 700, { hasEOL: true }), at("Easy", 120, 700)]);
    expect(lines).toEqual(["Serves 4", "Easy"]);
  });

  it("keeps a second column after the first instead of interleaving lines", () => {
    // Content-stream order: left column top to bottom, then right column.
    const lines = pageTextLines([
      at("Ingredients", 50, 700),
      at("1 onion", 50, 688),
      at("Method", 300, 700),
      at("Chop the onion.", 300, 688),
    ]);
    expect(lines).toEqual(["Ingredients", "1 onion", "Method", "Chop the onion."]);
  });

  it("turns large vertical gaps into a blank line and collapses whitespace", () => {
    const lines = pageTextLines([
      at("  Soup  ", 50, 700),
      at("For   the stock", 50, 660),
      at("", 0, 0, { hasEOL: true }),
      at("1 l water", 50, 648),
    ]);
    expect(lines).toEqual(["Soup", "", "For the stock", "1 l water"]);
  });

  it("returns nothing for an image-only page", () => {
    expect(pageTextLines([])).toEqual([]);
    expect(pageTextLines([at("", 0, 0), at("  ", 10, 10)])).toEqual([]);
  });
});

describe("joinPdfPages", () => {
  it("separates pages with a single blank line and drops leading/trailing blanks", () => {
    expect(joinPdfPages([["", "A", "", ""], [], ["B"]])).toBe("A\n\nB");
  });

  it("caps the text at a line boundary", () => {
    const line = "1 cup flour, sifted";
    const page = Array.from({ length: 2000 }, () => line);
    const text = joinPdfPages([page]);
    expect(text.length).toBeLessThanOrEqual(MAX_PDF_TEXT_CHARS);
    expect(text.split("\n").at(-1)).toBe(line);
  });
});

describe("hasUsableText", () => {
  it("treats page numbers and stray headers as a scanned PDF", () => {
    expect(hasUsableText("")).toBe(false);
    expect(hasUsableText("1\n\n2\n\n3 — — —")).toBe(false);
    expect(hasUsableText("Page 1 of 2\n\nScanned by CamScanner")).toBe(false);
  });

  it("accepts a real recipe", () => {
    expect(
      hasUsableText("Grandma's Stew\n2 lb beef\n3 carrots\nBrown the beef, add carrots.")
    ).toBe(true);
  });
});
