const FRACTIONS: ReadonlyArray<readonly [number, string]> = [
  [1 / 8, "⅛"],
  [1 / 4, "¼"],
  [1 / 3, "⅓"],
  [3 / 8, "⅜"],
  [1 / 2, "½"],
  [5 / 8, "⅝"],
  [2 / 3, "⅔"],
  [3 / 4, "¾"],
  [7 / 8, "⅞"],
];

const GLYPH_VALUES: Record<string, number> = Object.fromEntries(
  FRACTIONS.map(([value, glyph]) => [glyph, value])
);

/**
 * Formats an ingredient amount the way a cook reads it: 1.5 -> "1½", 0.333 -> "⅓".
 * Large amounts (grams, millilitres) are rounded to whole numbers.
 */
export function formatQuantity(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return "";
  if (value >= 20) return String(Math.round(value));

  const whole = Math.floor(value);
  const frac = value - whole;
  if (frac < 0.04) return String(whole);
  if (frac > 0.96) return String(whole + 1);

  const match = FRACTIONS.find(([f]) => Math.abs(f - frac) < 0.04);
  if (match) return whole > 0 ? `${whole}${match[1]}` : match[1];
  return String(Math.round(value * 100) / 100);
}

/** Multiplies a quantity by a servings factor; leaves "to taste" style (missing) amounts alone. */
export function scaleQuantity(quantity: number | undefined, factor: number): number | undefined {
  if (quantity === undefined || !Number.isFinite(factor) || factor <= 0) return quantity;
  return quantity * factor;
}

/**
 * Parses what people actually type into an amount field: "2", "0.5", "1/2", "1 1/2", "1½", "½".
 * Returns undefined for blank input and NaN for something unreadable.
 */
export function parseQuantity(input: string): number | undefined {
  const text = input.trim().replace(",", ".");
  if (!text) return undefined;

  const glyph = /^(\d+)?\s*([⅛¼⅓⅜½⅝⅔¾⅞])$/.exec(text);
  if (glyph) return Number(glyph[1] ?? 0) + GLYPH_VALUES[glyph[2]];

  const mixed = /^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/.exec(text);
  if (mixed) {
    const denominator = Number(mixed[3]);
    if (denominator === 0) return Number.NaN;
    return Number(mixed[1] ?? 0) + Number(mixed[2]) / denominator;
  }

  if (/^\d*\.?\d+$/.test(text)) return Number(text);
  return Number.NaN;
}
