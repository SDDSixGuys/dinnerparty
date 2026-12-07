import type { Ingredient } from "../../models";
import { cleanText, extractJsonLdBlocks } from "./html";
import { parseIngredient } from "./ingredientParser";
import type { FetchedPage, RawRecipe, RecipeExtractor } from "./types";

type JsonObject = Record<string, unknown>;

const isObject = (v: unknown): v is JsonObject =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const asArray = (v: unknown): unknown[] =>
  Array.isArray(v) ? v : v === undefined || v === null ? [] : [v];

/** True when a node's @type is (or includes) the given schema.org type. */
function hasType(node: JsonObject, type: string): boolean {
  return asArray(node["@type"]).some(
    (t) => typeof t === "string" && t.replace(/^(?:https?:\/\/schema\.org\/|schema:)/i, "") === type
  );
}

function text(v: unknown): string | undefined {
  if (typeof v === "string") return cleanText(v) || undefined;
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) return text(v.find((x) => text(x) !== undefined));
  if (isObject(v)) return text(v.name ?? v.text ?? v["@value"]);
  return undefined;
}

/** ISO-8601 duration ("PT1H30M", "P1DT2H") or loose text ("1 hour 30 mins") -> minutes. */
export function parseDurationMinutes(v: unknown): number | undefined {
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v) : undefined;
  // Real durations are short; the unanchored fallbacks below are quadratic on long digit runs.
  if (typeof v !== "string" || v.length > 100) return undefined;
  const s = v.trim();
  const iso =
    /^P(?:(\d+(?:\.\d+)?)W)?(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i.exec(
      s
    );
  if (iso && s.length > 1 && !/T$/i.test(s)) {
    const [w, d, h, m, sec] = iso.slice(1).map((x) => (x ? Number(x) : 0));
    return Math.round(w * 10_080 + d * 1440 + h * 60 + m + sec / 60);
  }
  const hours = /(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/i.exec(s);
  const mins = /(\d+)\s*(?:m|min|mins|minute|minutes)\b/i.exec(s);
  if (hours || mins) {
    return Math.round((hours ? Number(hours[1]) * 60 : 0) + (mins ? Number(mins[1]) : 0));
  }
  return /^\d+$/.test(s) ? Number(s) : undefined;
}

/** recipeYield: 4, "4", "4 servings", "Serves 4-6", ["4", "4 servings"] -> 4. */
export function parseYield(v: unknown): number | undefined {
  for (const item of asArray(v)) {
    if (typeof item === "number" && Number.isFinite(item)) return item;
    if (typeof item === "string") {
      const m = /(\d+(?:\.\d+)?)/.exec(item);
      if (m) return Number(m[1]);
    }
    if (isObject(item)) {
      const inner = parseYield(item.value ?? item.name);
      if (inner !== undefined) return inner;
    }
  }
  return undefined;
}

type Step = { text: string; stepName?: string; group?: string };

/** Flattens recipeInstructions (string, string[], HowToStep, HowToSection, ItemList) to steps. */
function parseInstructions(v: unknown, resolve: (n: unknown) => unknown, group?: string): Step[] {
  const steps: Step[] = [];
  for (const raw of asArray(v)) {
    const item = resolve(raw);
    if (typeof item === "string") {
      // A single blob may contain several steps separated by line breaks or list items.
      const parts = item
        .split(/<\/?(?:li|p|br)\b[^<>]*>|\r?\n/i)
        .map((p) => cleanText(p))
        .filter(Boolean);
      for (const p of parts) steps.push(group ? { text: p, group } : { text: p });
      continue;
    }
    if (!isObject(item)) continue;

    if (hasType(item, "HowToSection") || (item.itemListElement !== undefined && !item.text)) {
      const name = text(item.name);
      steps.push(...parseInstructions(item.itemListElement, resolve, name ?? group));
      continue;
    }

    const body = text(item.text) ?? text(item.description) ?? text(item.name);
    if (!body) continue;
    const step: Step = { text: body };
    const name = text(item.name);
    // Many sites repeat the step text (or a truncated copy) as its name; that adds nothing.
    if (name && name !== body && !body.startsWith(name.replace(/…$|\.\.\.$/, ""))) {
      step.stepName = name;
    }
    if (group) step.group = group;
    steps.push(step);
  }
  return steps;
}

function parseImage(v: unknown, resolve: (n: unknown) => unknown): string | undefined {
  for (const raw of asArray(v)) {
    const item = resolve(raw);
    if (typeof item === "string" && item.trim()) return item.trim();
    if (isObject(item)) {
      const url = item.url ?? item.contentUrl;
      if (typeof url === "string" && url.trim()) return url.trim();
    }
  }
  return undefined;
}

/**
 * Reads schema.org Recipe data from JSON-LD. Most recipe sites publish this for Google rich
 * results, so it's free, deterministic and usually more accurate than any model.
 */
export class JsonLdRecipeExtractor implements RecipeExtractor {
  readonly name = "json-ld";

  async extract(page: FetchedPage): Promise<RawRecipe | null> {
    const roots = extractJsonLdBlocks(page.html)
      .map(parseJsonLoosely)
      .filter((v) => v !== undefined);

    const byId = new Map<string, JsonObject>();
    const recipes: JsonObject[] = [];
    const visit = (node: unknown, depth: number): void => {
      if (depth > 8) return;
      if (Array.isArray(node)) return node.forEach((n) => visit(n, depth + 1));
      if (!isObject(node)) return;
      if (typeof node["@id"] === "string" && Object.keys(node).length > 1)
        byId.set(node["@id"], node);
      if (hasType(node, "Recipe")) recipes.push(node);
      for (const value of Object.values(node)) {
        if (typeof value === "object" && value !== null) visit(value, depth + 1);
      }
    };
    roots.forEach((r) => visit(r, 0));

    // Yoast-style graphs reference nodes by {"@id": ...}; follow those links.
    const resolve = (n: unknown): unknown =>
      isObject(n) && typeof n["@id"] === "string" && Object.keys(n).length === 1
        ? (byId.get(n["@id"]) ?? n)
        : n;

    const recipe =
      recipes.find((r) => r.recipeIngredient !== undefined || r.recipeInstructions !== undefined) ??
      recipes[0];
    return recipe ? this.toRaw(recipe, resolve) : null;
  }

  private toRaw(r: JsonObject, resolve: (n: unknown) => unknown): RawRecipe {
    const ingredients = asArray(r.recipeIngredient ?? r.ingredients)
      .map((i) => (typeof i === "string" ? parseIngredient(i) : undefined))
      .filter((i): i is Ingredient => i !== undefined);

    const prep = parseDurationMinutes(r.prepTime);
    const cook = parseDurationMinutes(r.cookTime);
    return {
      title: text(r.name) ?? text(r.headline),
      description: text(r.description),
      imageUrl: parseImage(r.image, resolve),
      ingredients,
      instructions: parseInstructions(r.recipeInstructions, resolve),
      prepTimeMinutes: prep,
      cookTimeMinutes: cook,
      totalTimeMinutes: parseDurationMinutes(r.totalTime),
      servings: parseYield(r.recipeYield),
      cuisine: text(r.recipeCuisine),
      course: text(r.recipeCategory),
    };
  }
}

/** JSON.parse that tolerates the usual CMS sloppiness (CDATA wrappers, raw control chars). */
function parseJsonLoosely(raw: string): unknown {
  const trimmed = raw
    .trim()
    .replace(/^<!\[CDATA\[|\]\]>$/g, "")
    .replace(/^\/\*[\s\S]*?\*\//, "")
    .trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    try {
      return JSON.parse(escapeControlCharsInStrings(trimmed));
    } catch {
      return undefined;
    }
  }
}

/** Escapes raw newlines/tabs inside JSON string literals (invalid, but common in the wild). */
function escapeControlCharsInStrings(json: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (const ch of json) {
    if (!inString) {
      if (ch === '"') inString = true;
      out += ch;
    } else if (escaped) {
      escaped = false;
      out += ch;
    } else if (ch === "\\") {
      escaped = true;
      out += ch;
    } else if (ch === '"') {
      inString = false;
      out += ch;
    } else if (ch === "\n") {
      out += "\\n";
    } else if (ch === "\t") {
      out += "\\t";
    } else {
      out += ch < " " ? " " : ch;
    }
  }
  return out;
}
