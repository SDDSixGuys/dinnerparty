import type { RecipeListParams } from "../api/recipes";

export const CUISINE_OPTIONS = [
  "American",
  "Mexican",
  "Italian",
  "Asian",
  "Indian",
  "Mediterranean",
  "French",
  "Other",
] as const;

export const COURSE_OPTIONS = [
  "Breakfast",
  "Lunch",
  "Dinner",
  "Snack",
  "Dessert",
  "Appetizer",
  "Side Dish",
  "Other",
] as const;

export const DIFFICULTY_OPTIONS = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
] as const;

export const TIME_OPTIONS = [15, 30, 45, 60, 90] as const;

/** Filters chosen in the filter sheet (search text and folder live elsewhere). */
export interface RecipeFilters {
  difficulty: string[];
  course: string[];
  cuisine: string[];
  maxTime?: number;
}

const list = (v: string | null) => (v ? v.split(",").filter(Boolean) : []);

/** Filters live in the URL so back/forward and shared links keep them. */
export function filtersFromParams(params: URLSearchParams): RecipeFilters {
  const maxTime = Number(params.get("maxTime"));
  return {
    difficulty: list(params.get("difficulty")),
    course: list(params.get("course")),
    cuisine: list(params.get("cuisine")),
    maxTime: Number.isFinite(maxTime) && maxTime > 0 ? maxTime : undefined,
  };
}

export function writeFilters(params: URLSearchParams, filters: RecipeFilters): URLSearchParams {
  const next = new URLSearchParams(params);
  const set = (key: string, value: string) => (value ? next.set(key, value) : next.delete(key));
  set("difficulty", filters.difficulty.join(","));
  set("course", filters.course.join(","));
  set("cuisine", filters.cuisine.join(","));
  set("maxTime", filters.maxTime ? String(filters.maxTime) : "");
  return next;
}

export function countFilters(filters: RecipeFilters): number {
  return (
    filters.difficulty.length +
    filters.course.length +
    filters.cuisine.length +
    (filters.maxTime ? 1 : 0)
  );
}

export function toListParams(
  filters: RecipeFilters,
  extra: { q?: string; folderId?: string; favorites?: boolean }
): RecipeListParams {
  const params: RecipeListParams = {};
  if (extra.q) params.q = extra.q;
  if (extra.folderId) params.folderId = extra.folderId;
  if (extra.favorites) params.isFavorite = true;
  if (filters.difficulty.length) params.difficulty = filters.difficulty;
  if (filters.course.length) params.course = filters.course;
  if (filters.cuisine.length) params.cuisine = filters.cuisine;
  if (filters.maxTime) params.maxTotalTime = filters.maxTime;
  return params;
}

export function toggleIn(values: string[], value: string): string[] {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
}
