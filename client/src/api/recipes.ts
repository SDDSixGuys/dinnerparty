import { HttpClient, httpClient } from "./http";
import type { ImageInput, ImageView } from "./types";

export type Difficulty = "easy" | "medium" | "hard";

export interface Ingredient {
  name: string;
  quantity?: number;
  unit?: string;
  notes?: string;
  group?: string;
}

export interface InstructionStep {
  stepNumber: number;
  stepName?: string;
  text: string;
  timerMinutes?: number;
  image: ImageView | null;
  group?: string;
}

export interface RecipeListItem {
  id: string;
  title: string;
  description?: string;
  image: ImageView | null;
  isFavorite: boolean;
  folderIds: string[];
  cuisine?: string;
  course?: string;
  difficulty: Difficulty;
  totalTimeMinutes: number;
  createdAt: string;
  updatedAt: string;
}

export interface RecipeDetail extends RecipeListItem {
  ingredients: Ingredient[];
  instructions: InstructionStep[];
  servings: number;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  tags: string[];
  sourceUrl?: string;
  sourceType: "manual" | "url_import";
  notes?: string;
}

/** Body accepted by create/update. Images use ImageInput (upload keys or an echoed ref). */
export interface RecipeInput {
  title?: string;
  description?: string;
  image?: ImageInput;
  ingredients?: Ingredient[];
  instructions?: Array<Omit<InstructionStep, "image"> & { image?: ImageInput }>;
  servings?: number;
  prepTimeMinutes?: number;
  cookTimeMinutes?: number;
  totalTimeMinutes?: number;
  difficulty?: Difficulty;
  cuisine?: string;
  course?: string;
  tags?: string[];
  folderIds?: string[];
  /** null clears the link (update only). */
  sourceUrl?: string | null;
  notes?: string;
  isFavorite?: boolean;
}

export interface RecipeListParams {
  q?: string;
  folderId?: string;
  isFavorite?: boolean;
  difficulty?: string[];
  cuisine?: string[];
  course?: string[];
  maxTotalTime?: number;
}

export class RecipeApiClient {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  list(params: RecipeListParams = {}) {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.folderId) qs.set("folderId", params.folderId);
    if (typeof params.isFavorite === "boolean") qs.set("isFavorite", String(params.isFavorite));
    if (params.difficulty?.length) qs.set("difficulty", params.difficulty.join(","));
    if (params.cuisine?.length) qs.set("cuisine", params.cuisine.join(","));
    if (params.course?.length) qs.set("course", params.course.join(","));
    if (params.maxTotalTime !== undefined) qs.set("maxTotalTime", String(params.maxTotalTime));
    const suffix = qs.toString() ? `?${qs}` : "";
    return this.http.json<{ recipes: RecipeListItem[] }>(`/api/recipes${suffix}`);
  }

  get(id: string) {
    return this.http.json<{ recipe: RecipeDetail }>(`/api/recipes/${encodeURIComponent(id)}`);
  }

  create(payload: RecipeInput) {
    return this.http.json<{ recipe: RecipeDetail }>("/api/recipes", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  /** Imports from a URL. Costs extra client-side tokens: it's the most expensive call. */
  import(url: string) {
    return this.http.json<{ recipe: RecipeDetail }>("/api/recipes/import", {
      method: "POST",
      body: JSON.stringify({ url }),
      cost: 5,
    });
  }

  /** Imports recipe text the user copied from a page that blocks automatic imports. */
  importText(text: string, sourceUrl?: string) {
    return this.http.json<{ recipe: RecipeDetail }>("/api/recipes/import-text", {
      method: "POST",
      body: JSON.stringify({ text, ...(sourceUrl && { sourceUrl }) }),
      cost: 5,
    });
  }

  /** Imports a page handed over by the iOS Shortcut (its Recipe JSON-LD or visible text). */
  importPage(page: { sourceUrl: string; recipeJson?: string; text?: string }) {
    return this.http.json<{ recipe: RecipeDetail }>("/api/recipes/import-page", {
      method: "POST",
      body: JSON.stringify(page),
      cost: 5,
    });
  }

  /**
   * Imports a scanned (image-only) PDF: the browser renders up to 4 pages to JPEG and sends
   * them base64-encoded. The server reads them in memory and stores only the recipe.
   */
  importScannedPdf(pages: string[]) {
    return this.http.json<{ recipe: RecipeDetail }>("/api/recipes/import-pdf", {
      method: "POST",
      body: JSON.stringify({ pages }),
      cost: 5,
    });
  }

  update(id: string, data: RecipeInput) {
    return this.http.json<{ recipe: RecipeDetail }>(`/api/recipes/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  delete(id: string) {
    return this.http.json<void>(`/api/recipes/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
}

export const recipeApiClient = new RecipeApiClient(httpClient);
