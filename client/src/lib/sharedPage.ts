/**
 * Reads what the iOS Shortcut hands over in the /import URL fragment. A fragment never reaches
 * the server or CDN logs, so the page content only travels in the import request itself.
 *
 *   /import#url=<page url>&recipe=<Recipe JSON-LD>   (or &text=<visible page text>)
 */
export interface SharedPage {
  sourceUrl: string;
  recipeJson?: string;
  text?: string;
  /** Recipe name from the JSON-LD, for the confirmation screen only. */
  title?: string;
  host: string;
}

/** Same caps as the server's importPageSchema. */
const MAX_RECIPE_JSON = 80_000;
const MAX_TEXT = 20_000;

function recipeName(json: string): string | undefined {
  try {
    const node: unknown = JSON.parse(json);
    if (typeof node === "object" && node !== null && "name" in node) {
      const name = (node as { name: unknown }).name;
      if (typeof name === "string" && name.trim()) return name.trim().slice(0, 200);
    }
  } catch {
    // The server decides whether it's usable; the preview just goes without a title.
  }
  return undefined;
}

export function parseSharedPage(hash: string): SharedPage | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const rawUrl = params.get("url");
  if (!rawUrl) return null;
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  const recipeJson = params.get("recipe")?.slice(0, MAX_RECIPE_JSON) || undefined;
  const text = params.get("text")?.trim().slice(0, MAX_TEXT) || undefined;
  if (!recipeJson && !text) return null;
  return {
    sourceUrl: url.href,
    recipeJson,
    text,
    title: recipeJson ? recipeName(recipeJson) : undefined,
    host: url.hostname.replace(/^www\./, ""),
  };
}
