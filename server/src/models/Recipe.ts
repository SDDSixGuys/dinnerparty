export type Difficulty = "easy" | "medium" | "hard";
export type RecipeSourceType = "manual" | "url_import";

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
  /** Stored image reference (see ImageRef). */
  image?: ImageRef;
  group?: string;
}

/**
 * A stored image is either an object we host in S3 (key + optional thumbnail key) or an
 * external https URL (e.g. the hero image of an imported recipe). Keys are resolved to
 * public URLs only at the API boundary so the storage location can change freely.
 */
export type ImageRef = { key: string; thumbKey?: string } | { externalUrl: string };

export interface Recipe {
  id: string;
  userId: string;
  title: string;
  description?: string;
  image?: ImageRef;
  ingredients: Ingredient[];
  instructions: InstructionStep[];
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  totalTimeMinutes: number;
  servings: number;
  cuisine?: string;
  course?: string;
  difficulty: Difficulty;
  tags: string[];
  folderIds: string[];
  sourceUrl?: string;
  sourceType: RecipeSourceType;
  notes?: string;
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
}
