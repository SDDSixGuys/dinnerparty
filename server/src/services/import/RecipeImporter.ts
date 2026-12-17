import type { Difficulty, Ingredient } from "../../models";
import type { PageImage } from "./types";

/** Recipe fields extracted from an external page, before it is saved for a user. */
export interface ImportedRecipe {
  title: string;
  description?: string;
  imageUrl?: string;
  ingredients: Ingredient[];
  instructions: Array<{
    stepNumber: number;
    stepName?: string;
    text: string;
    timerMinutes?: number;
    group?: string;
  }>;
  prepTimeMinutes?: number;
  cookTimeMinutes?: number;
  totalTimeMinutes?: number;
  servings?: number;
  cuisine?: string;
  course?: string;
  difficulty?: Difficulty;
  notes?: string;
}

/** Turns a recipe page URL, or recipe text the user pasted, into structured recipe data. */
export interface RecipeImporter {
  import(url: string, userId: string): Promise<ImportedRecipe>;
  /** For sites that refuse automated fetches: the user copies the recipe text themselves. */
  importText(text: string, userId: string, sourceUrl?: string): Promise<ImportedRecipe>;
  /** For scanned PDFs with no text layer: the client renders the pages to JPEG images. */
  importScannedPages(pages: PageImage[], userId: string): Promise<ImportedRecipe>;
  /** A page the user already has open, handed over by the iOS Shortcut (see SharedPage). */
  importSharedPage(page: SharedPage, userId: string): Promise<ImportedRecipe>;
}

/**
 * What the iOS Shortcut reads from the page in the user's own Safari, which has already got
 * past any bot protection: the page's schema.org Recipe JSON-LD when it has one, else its
 * visible text. Both are untrusted, exactly like pasted text.
 */
export interface SharedPage {
  sourceUrl: string;
  recipeJson?: string;
  text?: string;
}
