import { randomUUID } from "node:crypto";
import { NotFoundError, ValidationError } from "../errors/AppError";
import type { ImageRef, InstructionStep, Recipe } from "../models";
import type { FolderRepository } from "../repositories/FolderRepository";
import type { RecipeRepository } from "../repositories/RecipeRepository";
import type { CreateRecipeInput, ImageInput, UpdateRecipeInput } from "../schemas/recipe.schema";
import type { ImageService, ImageView } from "./ImageService";
import type { ImportedRecipe, RecipeImporter, SharedPage } from "./import/RecipeImporter";
import type { PageImage } from "./import/types";

const MAX_RECIPES_PER_USER = 2000;
/**
 * Upper bound on one stored recipe (UTF-8 JSON). The schema's per-field limits alone allow
 * items past DynamoDB's 400 KB limit, and every KB costs a write unit and is re-read by each
 * list/search, so oversized items would let one account throttle the shared provisioned
 * table. Real recipes are a few KB; the longest imports stay well under this.
 */
export const MAX_RECIPE_BYTES = 100 * 1024;

export interface RecipeFilters {
  q?: string;
  folderId?: string;
  isFavorite?: boolean;
  difficulty?: string[];
  cuisine?: string[];
  course?: string[];
  maxTotalTime?: number;
}

/** Shape returned to clients: storage refs resolved to URLs, ownership field dropped. */
export type RecipeView = Omit<Recipe, "userId" | "image" | "instructions"> & {
  image: ImageView | null;
  instructions: Array<Omit<InstructionStep, "image"> & { image: ImageView | null }>;
};

export type RecipeSummary = Pick<
  Recipe,
  | "id"
  | "title"
  | "description"
  | "isFavorite"
  | "folderIds"
  | "cuisine"
  | "course"
  | "difficulty"
  | "totalTimeMinutes"
  | "createdAt"
  | "updatedAt"
> & { image: ImageView | null };

export class RecipeService {
  constructor(
    private readonly recipes: RecipeRepository,
    private readonly folders: FolderRepository,
    private readonly images: ImageService,
    private readonly importer: RecipeImporter
  ) {}

  async list(userId: string, filters: RecipeFilters): Promise<RecipeSummary[]> {
    const all = await this.recipes.findAllByUser(userId);
    return searchRecipes(all, filters).map((r) => this.toSummary(r));
  }

  async get(id: string, userId: string): Promise<RecipeView> {
    return this.toView(await this.load(id, userId));
  }

  async create(input: CreateRecipeInput, userId: string): Promise<RecipeView> {
    const existing = await this.recipes.findAllByUser(userId);
    if (existing.length >= MAX_RECIPES_PER_USER) {
      throw new ValidationError(`You can store at most ${MAX_RECIPES_PER_USER} recipes`);
    }
    await this.assertFoldersExist(userId, input.folderIds);
    assertStorableSize(input);

    const now = new Date().toISOString();
    const recipe: Recipe = {
      ...input,
      id: randomUUID(),
      userId,
      sourceType: "manual",
      image: await this.resolveImage(userId, input.image, new Set(), true),
      instructions: await this.resolveSteps(userId, input.instructions, new Set()),
      createdAt: now,
      updatedAt: now,
    };
    return this.toView(await this.recipes.create(recipe));
  }

  async update(id: string, userId: string, input: UpdateRecipeInput): Promise<RecipeView> {
    const current = await this.load(id, userId);
    if (input.folderIds) await this.assertFoldersExist(userId, input.folderIds);
    // Checked before any image is committed, so a rejected save leaves no orphans behind.
    assertStorableSize({ ...current, ...input });

    const existingKeys = new Set(collectKeys(current));
    const next: Recipe = {
      ...current,
      ...input,
      sourceUrl: input.sourceUrl === null ? undefined : (input.sourceUrl ?? current.sourceUrl),
      image:
        input.image === undefined
          ? current.image
          : await this.resolveImage(userId, input.image, existingKeys, true),
      instructions:
        input.instructions === undefined
          ? current.instructions
          : await this.resolveSteps(userId, input.instructions, existingKeys),
      updatedAt: new Date().toISOString(),
    };

    const saved = await this.recipes.replace(next, current.updatedAt);

    const stillUsed = new Set(collectKeys(saved));
    await this.deleteImagesQuietly(
      userId,
      [...existingKeys].filter((k) => !stillUsed.has(k))
    );
    return this.toView(saved);
  }

  async delete(id: string, userId: string): Promise<void> {
    const recipe = await this.load(id, userId);
    if (!(await this.recipes.delete(id, userId))) throw new NotFoundError("Recipe not found");
    await this.deleteImagesQuietly(userId, collectKeys(recipe));
  }

  async importFromUrl(url: string, userId: string): Promise<RecipeView> {
    await this.assertCapacity(userId);
    return this.saveImported(await this.importer.import(url, userId), userId, url);
  }

  async importFromText(text: string, userId: string, sourceUrl?: string): Promise<RecipeView> {
    await this.assertCapacity(userId);
    const imported = await this.importer.importText(text, userId, sourceUrl);
    return this.saveImported(imported, userId, sourceUrl);
  }

  /** Scanned PDF pages (JPEG) are read in memory and discarded; only the recipe is saved. */
  async importFromScannedPages(pages: PageImage[], userId: string): Promise<RecipeView> {
    await this.assertCapacity(userId);
    const imported = await this.importer.importScannedPages(pages, userId);
    return this.saveImported(imported, userId, undefined);
  }

  /** A page handed over by the iOS Shortcut; the source link is kept like any URL import. */
  async importFromSharedPage(page: SharedPage, userId: string): Promise<RecipeView> {
    await this.assertCapacity(userId);
    const imported = await this.importer.importSharedPage(page, userId);
    return this.saveImported(imported, userId, page.sourceUrl);
  }

  private async assertCapacity(userId: string): Promise<void> {
    const existing = await this.recipes.findAllByUser(userId);
    if (existing.length >= MAX_RECIPES_PER_USER) {
      throw new ValidationError(`You can store at most ${MAX_RECIPES_PER_USER} recipes`);
    }
  }

  private async saveImported(
    imported: ImportedRecipe,
    userId: string,
    sourceUrl: string | undefined
  ): Promise<RecipeView> {
    const now = new Date().toISOString();
    const prep = imported.prepTimeMinutes ?? 0;
    const cook = imported.cookTimeMinutes ?? 0;

    const recipe: Recipe = {
      id: randomUUID(),
      userId,
      title: imported.title,
      description: imported.description,
      image: imported.imageUrl ? { externalUrl: imported.imageUrl } : undefined,
      ingredients: imported.ingredients,
      instructions: imported.instructions,
      prepTimeMinutes: prep,
      cookTimeMinutes: cook,
      totalTimeMinutes: imported.totalTimeMinutes ?? prep + cook,
      servings: imported.servings ?? 4,
      cuisine: imported.cuisine,
      course: imported.course,
      difficulty: imported.difficulty ?? "medium",
      tags: [],
      folderIds: [],
      sourceUrl,
      sourceType: sourceUrl ? "url_import" : "manual",
      notes: imported.notes,
      isFavorite: false,
      createdAt: now,
      updatedAt: now,
    };
    assertStorableSize(recipe);
    return this.toView(await this.recipes.create(recipe));
  }

  private async load(id: string, userId: string): Promise<Recipe> {
    const recipe = await this.recipes.findOne(id, userId);
    if (!recipe) throw new NotFoundError("Recipe not found");
    return recipe;
  }

  private async assertFoldersExist(userId: string, folderIds: string[]): Promise<void> {
    if (!folderIds.length) return;
    const owned = new Set((await this.folders.findAllByUser(userId)).map((f) => f.id));
    if (folderIds.some((id) => !owned.has(id))) throw new NotFoundError("Folder not found");
  }

  /**
   * Converts client image input into a stored ImageRef. Existing keys are only accepted if
   * they already belong to this recipe, so a client can't attach another user's objects.
   */
  private async resolveImage(
    userId: string,
    input: ImageInput | undefined,
    existingKeys: Set<string>,
    withThumb: boolean
  ): Promise<ImageRef | undefined> {
    if (!input) return undefined;
    if ("externalUrl" in input) return { externalUrl: input.externalUrl };
    if ("key" in input) {
      const keys = [input.key, input.thumbKey].filter((k): k is string => Boolean(k));
      if (keys.some((k) => !existingKeys.has(k))) {
        throw new ValidationError("Invalid image reference");
      }
      return { key: input.key, ...(input.thumbKey && { thumbKey: input.thumbKey }) };
    }
    const key = await this.images.commit(userId, input.uploadKey, "full");
    const thumbKey =
      withThumb && input.thumbUploadKey
        ? await this.images.commit(userId, input.thumbUploadKey, "thumb")
        : undefined;
    return { key, ...(thumbKey && { thumbKey }) };
  }

  private async resolveSteps(
    userId: string,
    steps: CreateRecipeInput["instructions"],
    existingKeys: Set<string>
  ): Promise<InstructionStep[]> {
    return Promise.all(
      steps.map(async ({ image, ...step }) => ({
        ...step,
        image: await this.resolveImage(userId, image, existingKeys, false),
      }))
    );
  }

  /** Image cleanup must never fail the user's request; orphans are harmless and cheap. */
  private async deleteImagesQuietly(userId: string, keys: string[]): Promise<void> {
    if (!keys.length) return;
    try {
      await this.images.deleteKeys(userId, keys);
    } catch (err) {
      console.error("Failed to delete images", { userId, count: keys.length, err });
    }
  }

  private toView(recipe: Recipe): RecipeView {
    const { userId, image, instructions, ...rest } = recipe;
    return {
      ...rest,
      image: this.images.toView(image),
      instructions: instructions.map((s) => ({ ...s, image: this.images.toView(s.image) })),
    };
  }

  private toSummary(r: Recipe): RecipeSummary {
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      isFavorite: r.isFavorite,
      folderIds: r.folderIds,
      cuisine: r.cuisine,
      course: r.course,
      difficulty: r.difficulty,
      totalTimeMinutes: r.totalTimeMinutes,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      image: this.images.toView(r.image),
    };
  }
}

function assertStorableSize(recipe: object): void {
  if (Buffer.byteLength(JSON.stringify(recipe), "utf8") > MAX_RECIPE_BYTES) {
    throw new ValidationError(
      "This recipe is too large to save. Try shortening the steps or notes."
    );
  }
}

function collectKeys(recipe: Recipe): string[] {
  const keys: string[] = [];
  const add = (ref?: ImageRef) => {
    if (ref && "key" in ref) {
      keys.push(ref.key);
      if (ref.thumbKey) keys.push(ref.thumbKey);
    }
  };
  add(recipe.image);
  recipe.instructions.forEach((s) => add(s.image));
  return keys;
}

/**
 * Filters and ranks a user's recipes. Exact substring matches rank above subsequence
 * ("fuzzy") matches, and title hits outrank ingredient, cuisine/course and description hits.
 */
export function searchRecipes(recipes: Recipe[], filters: RecipeFilters): Recipe[] {
  const ci = (values?: string[]) => values?.map((v) => v.toLowerCase());
  const cuisines = ci(filters.cuisine);
  const courses = ci(filters.course);

  let result = recipes.filter(
    (r) =>
      (!filters.folderId || r.folderIds.includes(filters.folderId)) &&
      (filters.isFavorite === undefined || r.isFavorite === filters.isFavorite) &&
      (!filters.difficulty?.length || filters.difficulty.includes(r.difficulty)) &&
      (!cuisines?.length || cuisines.includes((r.cuisine ?? "").toLowerCase())) &&
      (!courses?.length || courses.includes((r.course ?? "").toLowerCase())) &&
      (filters.maxTotalTime === undefined || r.totalTimeMinutes <= filters.maxTotalTime)
  );

  const term = filters.q?.trim().toLowerCase();
  if (term) {
    const scored = result
      .map((r) => {
        const score =
          matchScore(r.title, term) * 10 +
          (r.ingredients.some((i) => matchScore(i.name, term) > 0) ? 5 : 0) +
          matchScore(r.cuisine, term) * 2 +
          matchScore(r.course, term) * 2 +
          matchScore(r.description, term);
        return { r, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || b.r.updatedAt.localeCompare(a.r.updatedAt));
    return scored.map((x) => x.r);
  }

  result = [...result].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return result;
}

function matchScore(text: string | undefined, term: string): number {
  if (!text) return 0;
  const lower = text.toLowerCase();
  if (lower.includes(term)) return 1;
  let i = 0;
  for (const ch of lower) {
    if (ch === term[i]) i++;
    if (i === term.length) return 0.5;
  }
  return 0;
}
