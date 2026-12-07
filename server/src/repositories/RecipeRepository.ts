import { DynamoTable, defaultTable, isConditionalCheckFailed, keys } from "./DynamoTable";
import { ConflictError } from "../errors/AppError";
import type { Recipe } from "../models";

export class RecipeRepository {
  constructor(private readonly table: DynamoTable = defaultTable) {}

  /** All recipes for a user. Recipes are per-user and small, so filtering happens in memory. */
  findAllByUser(userId: string): Promise<Recipe[]> {
    return this.table.queryAll<Recipe>(`USER#${userId}`, "RECIPE#");
  }

  findOne(id: string, userId: string): Promise<Recipe | null> {
    return this.table.get<Recipe>(keys.recipe(userId, id));
  }

  async create(recipe: Recipe): Promise<Recipe> {
    await this.table.put(keys.recipe(recipe.userId, recipe.id), recipe, {
      condition: "attribute_not_exists(PK)",
    });
    return recipe;
  }

  /**
   * Replaces a recipe using optimistic concurrency: the write only succeeds if the stored
   * copy still has the `updatedAt` the caller read, so concurrent edits can't silently
   * overwrite each other.
   */
  async replace(recipe: Recipe, expectedUpdatedAt: string): Promise<Recipe> {
    try {
      await this.table.put(keys.recipe(recipe.userId, recipe.id), recipe, {
        condition: "attribute_exists(PK) AND #u = :expected",
        names: { "#u": "updatedAt" },
        values: { ":expected": expectedUpdatedAt },
      });
      return recipe;
    } catch (err) {
      if (isConditionalCheckFailed(err)) {
        throw new ConflictError("This recipe was changed elsewhere. Reload and try again.");
      }
      throw err;
    }
  }

  async replaceMany(recipes: Recipe[]): Promise<void> {
    await this.table.batchWrite(
      recipes.map((r) => ({ key: keys.recipe(r.userId, r.id), data: r }))
    );
  }

  async delete(id: string, userId: string): Promise<boolean> {
    try {
      await this.table.delete(keys.recipe(userId, id), "attribute_exists(PK)");
      return true;
    } catch (err) {
      if (isConditionalCheckFailed(err)) return false;
      throw err;
    }
  }
}
