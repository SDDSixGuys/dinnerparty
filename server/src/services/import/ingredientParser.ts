import type { Ingredient } from "../../models";
import { cleanText } from "./html";

const VULGAR_FRACTIONS: Record<string, string> = {
  "½": "1/2",
  "⅓": "1/3",
  "⅔": "2/3",
  "¼": "1/4",
  "¾": "3/4",
  "⅕": "1/5",
  "⅖": "2/5",
  "⅗": "3/5",
  "⅘": "4/5",
  "⅙": "1/6",
  "⅚": "5/6",
  "⅛": "1/8",
  "⅜": "3/8",
  "⅝": "5/8",
  "⅞": "7/8",
};

/** Lower-cased spelling -> canonical unit. */
const UNITS: Record<string, string> = {};
function addUnit(canonical: string, ...spellings: string[]): void {
  for (const s of [canonical, ...spellings]) UNITS[s] = canonical;
}
addUnit("cup", "cups", "c");
addUnit("tbsp", "tbsps", "tablespoon", "tablespoons", "tbs", "tbl", "tbls");
addUnit("tsp", "tsps", "teaspoon", "teaspoons");
addUnit("fl oz", "fluid ounce", "fluid ounces", "fl. oz");
addUnit("oz", "ounce", "ounces");
addUnit("lb", "lbs", "pound", "pounds");
addUnit("g", "gram", "grams", "gr", "grammes");
addUnit("kg", "kilogram", "kilograms", "kilo", "kilos");
addUnit("mg", "milligram", "milligrams");
addUnit("ml", "milliliter", "milliliters", "millilitre", "millilitres", "mls");
addUnit("l", "liter", "liters", "litre", "litres");
addUnit("pint", "pints", "pt");
addUnit("quart", "quarts", "qt");
addUnit("gallon", "gallons", "gal");
addUnit("pinch", "pinches");
addUnit("dash", "dashes");
addUnit("drop", "drops");
addUnit("clove", "cloves");
addUnit("can", "cans", "tin", "tins");
addUnit("jar", "jars");
addUnit("bottle", "bottles");
addUnit("stick", "sticks");
addUnit("slice", "slices");
addUnit("piece", "pieces");
addUnit("package", "packages", "pkg", "pkgs", "packet", "packets");
addUnit("bunch", "bunches");
addUnit("handful", "handfuls");
addUnit("sprig", "sprigs");
addUnit("head", "heads");
addUnit("stalk", "stalks");

/** Single-letter abbreviations whose meaning depends on case (T = tbsp, t = tsp). */
const CASE_SENSITIVE_UNITS: Record<string, string> = { T: "tbsp", t: "tsp" };

const NUMBER = String.raw`\d+(?:[.,]\d+)?(?:\s+\d+\s*\/\s*\d+)?|\d+\s*\/\s*\d+`;
const QUANTITY_RE = new RegExp(
  String.raw`^(${NUMBER})(?:\s*(?:-|–|—|to|or)\s*(?:${NUMBER}))?(?=[^\d/]|$)`,
  "i"
);

/** Parses "1", "1.5", "1,5", "1/2", "1 1/2" into a number. */
export function parseQuantity(raw: string): number | undefined {
  const s = raw.trim().replace(/\s*\/\s*/g, "/");
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(s);
  if (mixed) {
    const den = Number(mixed[3]);
    return den ? Number(mixed[1]) + Number(mixed[2]) / den : undefined;
  }
  const frac = /^(\d+)\/(\d+)$/.exec(s);
  if (frac) {
    const den = Number(frac[2]);
    return den ? Number(frac[1]) / den : undefined;
  }
  // A comma followed by 1-2 digits is a decimal comma (1,5); otherwise a thousands separator.
  const normalised = /^\d+,\d{1,2}$/.test(s) ? s.replace(",", ".") : s.replace(/,/g, "");
  const n = Number(normalised);
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : undefined;
}

function matchUnit(rest: string): { unit: string; length: number } | undefined {
  // Longest match first so "fl oz" beats "fl" and "fluid ounces" beats "fluid".
  const m = /^([a-z]+\.?(?:\s+[a-z]+\.?)?)/i.exec(rest);
  if (!m) return undefined;
  const words = m[1].split(/\s+/);
  for (let n = words.length; n >= 1; n--) {
    const candidate = words.slice(0, n).join(" ");
    const bare = candidate.replace(/\.$/, "");
    const canonical = CASE_SENSITIVE_UNITS[bare] ?? UNITS[bare.toLowerCase()];
    if (!canonical) continue;
    const length = rest.indexOf(candidate) + candidate.length;
    const next = rest.slice(length);
    // A unit must be a whole word: "g" in "garlic" or "c" in "carrots" is not a unit.
    if (next && /^[a-z]/i.test(next)) continue;
    return { unit: canonical, length };
  }
  return undefined;
}

/**
 * Best-effort split of a free-text ingredient line into quantity, unit, name and notes.
 * When the line doesn't start with a quantity we keep it whole as the name, since guessing
 * wrong is worse than leaving the user's text untouched.
 */
export function parseIngredient(line: string, group?: string): Ingredient | undefined {
  // Real ingredient lines are short (name ≤ 200 + notes ≤ 500 once normalised); capping the
  // input keeps the unanchored "(…)" suffix match below from going quadratic on hostile pages.
  const original = cleanText(line.slice(0, 1000)).replace(/^[-–•*▢□]\s*/, "");
  if (!original) return undefined;
  const base: Ingredient = group ? { name: original, group } : { name: original };

  let text = original;
  for (const [glyph, ascii] of Object.entries(VULGAR_FRACTIONS)) {
    text = text
      .replace(new RegExp(`(\\d)${glyph}`, "g"), `$1 ${ascii}`)
      .split(glyph)
      .join(ascii);
  }
  text = text.replace(/(\d)⁄(\d)/g, "$1/$2"); // fraction slash

  const qm = QUANTITY_RE.exec(text);
  if (!qm) return base;
  const quantity = parseQuantity(qm[1]);
  if (quantity === undefined) return base;

  let rest = text.slice(qm[0].length).trim();
  const notes: string[] = [];

  // "1 (14 oz) can tomatoes" / "1 can (14 oz) tomatoes" — the package size is useful but
  // isn't part of the ingredient name.
  const takeParen = (): void => {
    const paren = /^\(([^)]*)\)\s*/.exec(rest);
    if (!paren) return;
    if (paren[1].trim()) notes.push(paren[1].trim());
    rest = rest.slice(paren[0].length);
  };
  takeParen();

  let unit: string | undefined;
  const um = matchUnit(rest);
  if (um) {
    unit = um.unit;
    rest = rest.slice(um.length).trim();
    takeParen();
  }
  rest = rest.replace(/^of\s+/i, "");

  // Trailing "(optional)" / "(about 2 cups)" and anything after the first comma are notes.
  const trailing = /\s*\(([^)]*)\)\s*$/.exec(rest);
  if (trailing) {
    if (trailing[1].trim()) notes.push(trailing[1].trim());
    rest = rest.slice(0, trailing.index);
  }
  const comma = rest.indexOf(",");
  if (comma > 0) {
    const after = rest.slice(comma + 1).trim();
    if (after) notes.push(after);
    rest = rest.slice(0, comma);
  }

  const name = rest.trim();
  if (!name) return base;
  const result: Ingredient = { name, quantity };
  if (unit) result.unit = unit;
  if (notes.length) result.notes = notes.join("; ");
  if (group) result.group = group;
  return result;
}
