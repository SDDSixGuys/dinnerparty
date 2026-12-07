import { describe, expect, it } from "vitest";
import type { RecipeDetail } from "../../api/recipes";
import {
  draftFromRecipe,
  draftToInput,
  emptyDraft,
  isUploading,
  photoToInput,
  validateDraft,
} from "./formModel";

const view = (key: string) => ({
  url: `https://img/${key}`,
  thumbUrl: `https://img/${key}-t`,
  ref: { key, thumbKey: `${key}-t` },
});

const recipe: RecipeDetail = {
  id: "r1",
  title: "Pancakes",
  description: "Fluffy",
  image: view("hero"),
  isFavorite: false,
  folderIds: ["f1"],
  difficulty: "easy",
  totalTimeMinutes: 25,
  createdAt: "",
  updatedAt: "",
  ingredients: [{ name: "Flour", quantity: 1.5, unit: "cup" }],
  instructions: [
    { stepNumber: 2, text: "Cook", image: null, timerMinutes: 3 },
    { stepNumber: 1, text: "Mix", image: view("step1") },
  ],
  servings: 4,
  prepTimeMinutes: 10,
  cookTimeMinutes: 15,
  tags: ["breakfast"],
  sourceType: "manual",
};

describe("photoToInput", () => {
  it("echoes an existing image's ref verbatim", () => {
    expect(photoToInput({ status: "existing", view: view("a") })).toEqual({
      key: "a",
      thumbKey: "a-t",
    });
  });

  it("sends upload keys for a new photo and null for a removed one", () => {
    expect(
      photoToInput({ status: "ready", uploadKey: "u", thumbUploadKey: "t", previewUrl: "blob:" })
    ).toEqual({ uploadKey: "u", thumbUploadKey: "t" });
    expect(photoToInput({ status: "ready", uploadKey: "u", previewUrl: "blob:" })).toEqual({
      uploadKey: "u",
    });
    expect(photoToInput({ status: "empty" })).toBeNull();
  });
});

describe("draftFromRecipe / draftToInput", () => {
  it("round-trips a recipe, ordering steps and echoing step image refs", () => {
    const input = draftToInput(draftFromRecipe(recipe), "update");
    expect(input.image).toEqual({ key: "hero", thumbKey: "hero-t" });
    expect(input.instructions?.map((s) => s.text)).toEqual(["Mix", "Cook"]);
    expect(input.instructions?.[0]).toMatchObject({ stepNumber: 1, image: { key: "step1" } });
    expect(input.instructions?.[1]).not.toHaveProperty("image");
    expect(input.instructions?.[1].timerMinutes).toBe(3);
    expect(input.ingredients).toEqual([
      { name: "Flour", quantity: 1.5, unit: "cup", notes: undefined, group: undefined },
    ]);
    expect(input.totalTimeMinutes).toBe(25);
    expect(input.tags).toEqual(["breakfast"]);
  });

  it("sends null on update when the hero photo was removed, and clears text with ''", () => {
    const draft = {
      ...draftFromRecipe(recipe),
      photo: { status: "empty" as const },
      description: "",
    };
    const input = draftToInput(draft, "update");
    expect(input.image).toBeNull();
    expect(input.description).toBe("");
  });

  it("omits empty photos and blank rows on create", () => {
    const draft = { ...emptyDraft(2), title: "  Toast  " };
    const input = draftToInput(draft, "create");
    expect(input).not.toHaveProperty("image");
    expect(input.title).toBe("Toast");
    expect(input.ingredients).toEqual([]);
    expect(input.instructions).toEqual([]);
    expect(input.servings).toBe(2);
    expect(input.description).toBeUndefined();
  });

  it("parses fractional amounts typed by the user", () => {
    const draft = emptyDraft();
    draft.title = "x";
    draft.ingredients[0] = { ...draft.ingredients[0], name: "Sugar", quantity: "1 1/2" };
    expect(draftToInput(draft, "create").ingredients?.[0].quantity).toBe(1.5);
  });
});

describe("validateDraft", () => {
  it("requires a title, finished uploads and readable amounts", () => {
    const draft = emptyDraft();
    expect(validateDraft(draft)).toMatch(/title/);

    draft.title = "Soup";
    expect(validateDraft(draft)).toBeNull();

    const uploading = { ...draft, photo: { status: "uploading" as const, localUrl: "blob:" } };
    expect(isUploading(uploading)).toBe(true);
    expect(validateDraft(uploading)).toMatch(/upload/);

    draft.ingredients[0] = { ...draft.ingredients[0], name: "Salt", quantity: "a pinch" };
    expect(validateDraft(draft)).toMatch(/Salt/);
  });
});
