import type { RecipeListParams } from "../api/recipes";

export const queryKeys = {
  recipes: ["recipes"] as const,
  recipeLists: ["recipes", "list"] as const,
  recipeList: (params: RecipeListParams) => ["recipes", "list", params] as const,
  recipe: (id: string) => ["recipes", "detail", id] as const,
  folders: ["folders"] as const,
};
