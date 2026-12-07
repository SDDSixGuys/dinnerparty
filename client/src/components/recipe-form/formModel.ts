import type { Difficulty, RecipeDetail, RecipeInput } from "../../api/recipes";
import type { ImageInput, ImageView } from "../../api/types";
import { formatQuantity, parseQuantity } from "../../lib/quantity";

/**
 * Photo field state.
 *  - existing:  the image the recipe already has; saved by echoing `view.ref` back unchanged
 *  - uploading: picked, being compressed/uploaded; `localUrl` is an object URL for preview
 *  - ready:     uploaded to S3; saved as { uploadKey, thumbUploadKey }
 */
export type PhotoState =
  | { status: "empty" }
  | { status: "existing"; view: ImageView }
  | { status: "uploading"; localUrl: string }
  | { status: "ready"; uploadKey: string; thumbUploadKey?: string; previewUrl: string };

export interface IngredientDraft {
  key: string;
  quantity: string;
  unit: string;
  name: string;
  notes: string;
  group?: string;
}

export interface StepDraft {
  key: string;
  stepName: string;
  text: string;
  timerMinutes: string;
  photo: PhotoState;
  group?: string;
}

export interface RecipeDraft {
  title: string;
  description: string;
  photo: PhotoState;
  prepTime: string;
  cookTime: string;
  servings: string;
  difficulty: Difficulty;
  cuisine: string;
  course: string;
  folderIds: string[];
  tags: string;
  sourceUrl: string;
  notes: string;
  ingredients: IngredientDraft[];
  steps: StepDraft[];
}

let keySeq = 0;
/** Stable React keys for rows (crypto.randomUUID isn't available on plain-http LAN dev). */
export function newKey(): string {
  keySeq += 1;
  return `row-${keySeq}`;
}

export const EMPTY_PHOTO: PhotoState = { status: "empty" };

export function emptyIngredient(): IngredientDraft {
  return { key: newKey(), quantity: "", unit: "", name: "", notes: "" };
}

export function emptyStep(): StepDraft {
  return { key: newKey(), stepName: "", text: "", timerMinutes: "", photo: EMPTY_PHOTO };
}

export function emptyDraft(defaultServings = 4, folderIds: string[] = []): RecipeDraft {
  return {
    title: "",
    description: "",
    photo: EMPTY_PHOTO,
    prepTime: "",
    cookTime: "",
    servings: String(defaultServings),
    difficulty: "medium",
    cuisine: "",
    course: "",
    folderIds,
    tags: "",
    sourceUrl: "",
    notes: "",
    ingredients: [emptyIngredient()],
    steps: [emptyStep()],
  };
}

const numText = (n: number | undefined) => (n ? String(n) : "");
const photoOf = (view: ImageView | null): PhotoState =>
  view ? { status: "existing", view } : EMPTY_PHOTO;

export function draftFromRecipe(r: RecipeDetail): RecipeDraft {
  return {
    title: r.title,
    description: r.description ?? "",
    photo: photoOf(r.image),
    prepTime: numText(r.prepTimeMinutes),
    cookTime: numText(r.cookTimeMinutes),
    servings: numText(r.servings),
    difficulty: r.difficulty,
    cuisine: r.cuisine ?? "",
    course: r.course ?? "",
    folderIds: r.folderIds,
    tags: r.tags.join(", "),
    sourceUrl: r.sourceUrl ?? "",
    notes: r.notes ?? "",
    ingredients: r.ingredients.length
      ? r.ingredients.map((i) => ({
          key: newKey(),
          quantity: formatQuantity(i.quantity),
          unit: i.unit ?? "",
          name: i.name,
          notes: i.notes ?? "",
          group: i.group,
        }))
      : [emptyIngredient()],
    steps: r.instructions.length
      ? [...r.instructions]
          .sort((a, b) => a.stepNumber - b.stepNumber)
          .map((s) => ({
            key: newKey(),
            stepName: s.stepName ?? "",
            text: s.text,
            timerMinutes: numText(s.timerMinutes),
            photo: photoOf(s.image),
            group: s.group,
          }))
      : [emptyStep()],
  };
}

/**
 * How a photo is sent to the API: new uploads as upload keys, untouched photos by echoing the
 * stored ref, and removed photos as null. Never base64.
 */
export function photoToInput(photo: PhotoState): ImageInput | undefined {
  switch (photo.status) {
    case "existing":
      return photo.view.ref;
    case "ready":
      return photo.thumbUploadKey
        ? { uploadKey: photo.uploadKey, thumbUploadKey: photo.thumbUploadKey }
        : { uploadKey: photo.uploadKey };
    case "empty":
      return null;
    case "uploading":
      return undefined;
  }
}

export function isUploading(draft: RecipeDraft): boolean {
  return (
    draft.photo.status === "uploading" || draft.steps.some((s) => s.photo.status === "uploading")
  );
}

const minutes = (v: string) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Returns a message for the first problem, or null if the draft can be saved. */
export function validateDraft(draft: RecipeDraft): string | null {
  if (!draft.title.trim()) return "Give your recipe a title.";
  if (isUploading(draft)) return "Wait for photos to finish uploading.";
  for (const i of draft.ingredients) {
    if (!i.name.trim()) continue;
    const q = parseQuantity(i.quantity);
    if (q !== undefined && Number.isNaN(q)) {
      return `Check the amount for “${i.name.trim()}”. Use numbers like 2, 1.5 or 1 1/2.`;
    }
  }
  if (draft.sourceUrl.trim() && !/^https?:\/\/\S+$/i.test(draft.sourceUrl.trim())) {
    return "The source link should start with http:// or https://";
  }
  return null;
}

/**
 * Converts the form into the API body. On update, instructions are a full replacement, so
 * every step is sent with its image (existing steps echo their stored ref).
 */
export function draftToInput(draft: RecipeDraft, mode: "create" | "update"): RecipeInput {
  const prep = minutes(draft.prepTime);
  const cook = minutes(draft.cookTime);
  const servings = Number(draft.servings);
  const trimOrUndefined = (v: string) => v.trim() || undefined;
  // PATCH leaves omitted fields unchanged, so a cleared text field must be sent as "".
  const text = (v: string) => (mode === "update" ? v.trim() : trimOrUndefined(v));

  const input: RecipeInput = {
    title: draft.title.trim(),
    description: text(draft.description),
    prepTimeMinutes: prep,
    cookTimeMinutes: cook,
    totalTimeMinutes: prep + cook,
    servings: Number.isFinite(servings) && servings > 0 ? servings : 0,
    difficulty: draft.difficulty,
    cuisine: text(draft.cuisine),
    course: text(draft.course),
    folderIds: draft.folderIds,
    tags: [
      ...new Set(
        draft.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      ),
    ],
    // On update a blank link is sent as null, which clears it.
    sourceUrl: draft.sourceUrl.trim() || (mode === "update" ? null : undefined),
    notes: text(draft.notes),
    ingredients: draft.ingredients
      .filter((i) => i.name.trim())
      .map((i) => ({
        name: i.name.trim(),
        quantity: parseQuantity(i.quantity),
        unit: trimOrUndefined(i.unit),
        notes: trimOrUndefined(i.notes),
        group: i.group,
      })),
    instructions: draft.steps
      .filter((s) => s.text.trim())
      .map((s, idx) => {
        const timer = Number(s.timerMinutes);
        const image = photoToInput(s.photo);
        return {
          stepNumber: idx + 1,
          stepName: trimOrUndefined(s.stepName),
          text: s.text.trim(),
          timerMinutes: Number.isFinite(timer) && timer > 0 ? timer : undefined,
          group: s.group,
          ...(image ? { image } : {}),
        };
      }),
  };

  const image = photoToInput(draft.photo);
  if (mode === "update") input.image = image ?? null;
  else if (image) input.image = image;
  return input;
}
