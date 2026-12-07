import type { Difficulty, Ingredient } from "../../models";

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
}
