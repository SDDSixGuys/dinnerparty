/**
 * Turns PDF.js text items back into readable lines. Kept free of PDF.js imports so it's a
 * pure, testable function (and so the main bundle never pulls PDF.js in).
 */

/** The subset of a PDF.js TextItem this needs. */
export interface PdfTextItem {
  str: string;
  /** [a, b, c, d, x, y] text matrix; x/y are the item's baseline origin in PDF units. */
  transform: number[];
  width: number;
  height: number;
  /** PDF.js sets this when the text is followed by a line break. */
  hasEOL?: boolean;
}

/** Most text a recipe import may send; matches the server's import-text limit. */
export const MAX_PDF_TEXT_CHARS = 20_000;

/**
 * Rebuilds one page's lines. Items are kept in content-stream order (which follows columns,
 * so a two-column "ingredients | method" layout doesn't get interleaved) and a new line starts
 * whenever the baseline moves by more than a fraction of the font size. A noticeably larger
 * vertical gap becomes a blank line so headings and sections stay separated.
 */
export function pageTextLines(items: PdfTextItem[]): string[] {
  const lines: string[] = [];
  let current = "";
  let lastY: number | null = null;
  let lastEndX = 0;
  let lastHeight = 0;
  let forceBreak = false;

  const flush = () => {
    const line = current.replace(/\s+/g, " ").trim();
    if (line) lines.push(line);
    current = "";
  };

  for (const item of items) {
    // Empty items carry no usable position (PDF.js emits them as bare line-break markers).
    if (!item.str) {
      forceBreak ||= Boolean(item.hasEOL);
      continue;
    }
    const x = item.transform[4] ?? 0;
    const y = item.transform[5] ?? 0;
    const size = Math.abs(item.height) || Math.abs(item.transform[3] ?? 0) || 10;

    if (lastY !== null) {
      const dy = Math.abs(y - lastY);
      const lineHeight = Math.max(size, lastHeight);
      if (forceBreak || dy > lineHeight * 0.5) {
        flush();
        // A gap of roughly two lines or more reads as a paragraph/section break.
        if (dy > lineHeight * 1.8 && lines.length && lines.at(-1) !== "") lines.push("");
      } else if (
        current &&
        !/\s$/.test(current) &&
        !/^\s/.test(item.str) &&
        x - lastEndX > size * 0.15
      ) {
        // Same line, but a visible gap: the PDF positioned words separately.
        current += " ";
      }
    }

    current += item.str;
    lastY = y;
    lastEndX = x + item.width;
    lastHeight = size;
    forceBreak = Boolean(item.hasEOL);
  }
  flush();
  while (lines.at(-1) === "") lines.pop();
  return lines;
}

/** Joins pages with a blank line, collapses runs of blank lines and caps the total length. */
export function joinPdfPages(pages: string[][], maxChars = MAX_PDF_TEXT_CHARS): string {
  const out: string[] = [];
  for (const page of pages) {
    for (const line of page) {
      if (line === "" && (out.length === 0 || out.at(-1) === "")) continue;
      out.push(line);
    }
    if (out.length && out.at(-1) !== "") out.push("");
  }
  while (out.at(-1) === "") out.pop();

  let text = out.join("\n");
  if (text.length > maxChars) {
    // Cut at a line boundary so the model never sees half an ingredient.
    const cut = text.lastIndexOf("\n", maxChars);
    text = text.slice(0, cut > maxChars / 2 ? cut : maxChars).trimEnd();
  }
  return text;
}

/**
 * Below this many letters/digits the PDF is treated as scanned (image-only): page numbers or
 * a stray header aren't a recipe, so the pages are sent as images instead.
 */
export const MIN_PDF_TEXT_CHARS = 40;

export function hasUsableText(text: string): boolean {
  return text.replace(/[^\p{L}\p{N}]/gu, "").length >= MIN_PDF_TEXT_CHARS;
}
