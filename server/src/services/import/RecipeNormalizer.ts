import { z } from "zod";
import { ValidationError } from "../../errors/AppError";
import type { Ingredient } from "../../models";
import { cleanText } from "./html";
import type { ImportedRecipe } from "./RecipeImporter";
import type { RawRecipe } from "./types";

/*
 * Lenient-in, strict-out schema. Extractor output (scraped or model-generated) is never
 * trusted, but rejecting a whole import because one step is 5,001 chars would be hostile,
 * so values are coerced, truncated and clamped to the limits in recipe.schema.ts instead.
 */

const toNumber = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : typeof v === "string" ? parseFloat(v) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

const str = (max: number) =>
  z
    .unknown()
    .optional()
    .transform((v): string | undefined => {
      const s = typeof v === "string" ? cleanText(v) : typeof v === "number" ? String(v) : "";
      return s ? Array.from(s).slice(0, max).join("").trim() : undefined;
    });

const num = (min: number, max: number, integer: boolean) =>
  z
    .unknown()
    .optional()
    .transform((v): number | undefined => {
      const n = toNumber(v);
      if (n === undefined || n < 0) return undefined;
      const rounded = integer ? Math.round(n) : Math.round(n * 1000) / 1000;
      return Math.min(max, Math.max(min, rounded));
    });

const minutes = num(0, 10_080, true);

/** Accepts anything, keeps only plain objects, caps the length before per-item parsing. */
const objectList = <T>(item: z.ZodType<T | undefined>, max: number) =>
  z
    .unknown()
    .optional()
    .transform((v): T[] =>
      (Array.isArray(v) ? v : [])
        .filter((x) => typeof x === "object" && x !== null && !Array.isArray(x))
        .map((x) => item.parse(x))
        .filter((x): x is T => x !== undefined)
        .slice(0, max)
    );

const ingredientSchema = z
  .looseObject({
    name: str(200),
    quantity: num(0, 100_000, false),
    unit: str(50),
    notes: str(500),
    group: str(100),
  })
  .transform((i): Ingredient | undefined => {
    if (!i.name) return undefined;
    const out: Ingredient = { name: i.name };
    if (i.quantity !== undefined) out.quantity = i.quantity;
    if (i.unit) out.unit = i.unit;
    if (i.notes) out.notes = i.notes;
    if (i.group) out.group = i.group;
    return out;
  });

type Step = ImportedRecipe["instructions"][number];

const stepSchema = z
  .looseObject({
    text: str(5000),
    stepName: str(200),
    timerMinutes: num(0, 1440, false),
    group: str(100),
  })
  .transform((s): Omit<Step, "stepNumber"> | undefined => {
    if (!s.text) return undefined;
    const out: Omit<Step, "stepNumber"> = { text: s.text };
    if (s.stepName) out.stepName = s.stepName;
    if (s.timerMinutes) out.timerMinutes = s.timerMinutes;
    if (s.group) out.group = s.group;
    return out;
  });

const rawRecipeSchema = z.object({
  title: str(200),
  description: str(2000),
  imageUrl: z.unknown().optional(),
  ingredients: objectList(ingredientSchema, 200),
  instructions: objectList(stepSchema, 100),
  prepTimeMinutes: minutes,
  cookTimeMinutes: minutes,
  totalTimeMinutes: minutes,
  servings: num(0, 1000, false),
  cuisine: str(100),
  course: str(100),
  difficulty: z
    .unknown()
    .optional()
    .transform((v) => {
      const d = typeof v === "string" ? v.trim().toLowerCase() : "";
      return d === "easy" || d === "medium" || d === "hard" ? d : undefined;
    }),
  notes: str(5000),
});

/**
 * Keeps an image only if it's an absolute https URL after resolving against the page URL.
 * Plain http would be blocked as mixed content (and leaks the viewer's IP in cleartext).
 */
export function resolveImageUrl(raw: unknown, pageUrl: string): string | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  try {
    const url = new URL(raw.trim(), pageUrl);
    if (url.protocol !== "https:" || url.username || url.password) return undefined;
    const href = url.href;
    return href.length <= 2048 ? href : undefined;
  } catch {
    return undefined;
  }
}

/** Validates/clamps extractor output into an ImportedRecipe. */
export class RecipeNormalizer {
  normalize(raw: RawRecipe, pageUrl: string): ImportedRecipe {
    const r = rawRecipeSchema.parse(raw);
    if (!r.title) throw new ValidationError("We couldn't find a recipe title on that page");

    const recipe: ImportedRecipe = {
      title: r.title,
      ingredients: r.ingredients,
      instructions: r.instructions.map((s, i) => ({ ...s, stepNumber: i + 1 })),
    };
    const optional = {
      description: r.description,
      imageUrl: resolveImageUrl(r.imageUrl, pageUrl),
      prepTimeMinutes: r.prepTimeMinutes,
      cookTimeMinutes: r.cookTimeMinutes,
      totalTimeMinutes:
        r.totalTimeMinutes ??
        (r.prepTimeMinutes !== undefined || r.cookTimeMinutes !== undefined
          ? Math.min(10_080, (r.prepTimeMinutes ?? 0) + (r.cookTimeMinutes ?? 0))
          : undefined),
      servings: r.servings,
      cuisine: r.cuisine,
      course: r.course,
      difficulty: r.difficulty,
      notes: r.notes,
    } satisfies Partial<ImportedRecipe>;
    for (const [key, value] of Object.entries(optional)) {
      if (value !== undefined) Object.assign(recipe, { [key]: value });
    }
    return recipe;
  }

  /** A recipe worth saving has a title and at least some ingredients or steps. */
  static isUsable(recipe: ImportedRecipe): boolean {
    return recipe.ingredients.length > 0 || recipe.instructions.length > 0;
  }
}
