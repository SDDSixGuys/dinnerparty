import { z } from "zod";
import { matchesMagicBytes } from "../services/ImageService";
import type { PageImage } from "../services/import/types";

const text = (max: number) => z.string().trim().max(max);
const minutes = z.number().int().min(0).max(10_080);

/**
 * How the client refers to an image when saving:
 *  - { uploadKey, thumbUploadKey? }  a freshly uploaded image from POST /api/uploads
 *  - { key, thumbKey? }              keep an image the recipe already has (echo `image.ref`)
 *  - { externalUrl }                 an https image hosted elsewhere (e.g. imported recipes)
 *  - null                            remove the image
 */
export const imageInputSchema = z
  .union([
    z
      .object({ uploadKey: z.string().max(200), thumbUploadKey: z.string().max(200).optional() })
      .strict(),
    z.object({ key: z.string().max(200), thumbKey: z.string().max(200).optional() }).strict(),
    z.object({ externalUrl: z.url({ protocol: /^https$/ }).max(2048) }).strict(),
  ])
  .nullable();

export type ImageInput = z.infer<typeof imageInputSchema>;

const ingredientSchema = z
  .object({
    name: text(200).min(1, "Ingredient name is required"),
    quantity: z.number().min(0).max(100_000).optional(),
    unit: text(50).optional(),
    notes: text(500).optional(),
    group: text(100).optional(),
  })
  .strict();

const instructionSchema = z
  .object({
    stepNumber: z.number().int().min(1).max(500),
    stepName: text(200).optional(),
    text: text(5000).min(1, "Step text is required"),
    timerMinutes: z.number().min(0).max(1440).optional(),
    image: imageInputSchema.optional(),
    group: text(100).optional(),
  })
  .strict();

const recipeFields = {
  title: text(200).min(1, "Title is required"),
  description: text(2000).optional(),
  image: imageInputSchema.optional(),
  ingredients: z.array(ingredientSchema).max(200, "Too many ingredients"),
  instructions: z.array(instructionSchema).max(100, "Too many steps"),
  prepTimeMinutes: minutes,
  cookTimeMinutes: minutes,
  totalTimeMinutes: minutes,
  servings: z.number().min(0).max(1000),
  cuisine: text(100).optional(),
  course: text(100).optional(),
  difficulty: z.enum(["easy", "medium", "hard"]),
  tags: z.array(text(50).min(1)).max(30),
  folderIds: z.array(z.uuid()).max(50),
  sourceUrl: z
    .url({ protocol: /^https?$/ })
    .max(2048)
    .optional(),
  notes: text(5000).optional(),
  isFavorite: z.boolean(),
};

export const createRecipeSchema = z
  .object({
    ...recipeFields,
    ingredients: recipeFields.ingredients.default([]),
    instructions: recipeFields.instructions.default([]),
    prepTimeMinutes: minutes.default(0),
    cookTimeMinutes: minutes.default(0),
    totalTimeMinutes: minutes.default(0),
    servings: recipeFields.servings.default(4),
    difficulty: recipeFields.difficulty.default("medium"),
    tags: recipeFields.tags.default([]),
    folderIds: recipeFields.folderIds.default([]),
    isFavorite: recipeFields.isFavorite.default(false),
  })
  .strict();

export const updateRecipeSchema = z
  .object({ ...recipeFields, sourceUrl: recipeFields.sourceUrl.unwrap().nullable() })
  .partial()
  .strict();

export const importRecipeSchema = z
  .object({ url: z.url({ protocol: /^https?$/ }).max(2048, "URL is too long") })
  .strict();

export const importTextSchema = z
  .object({
    text: z
      .string()
      .trim()
      .min(20, "Paste the recipe's ingredients and steps")
      .max(20_000, "That's too much text. Paste just the recipe."),
    sourceUrl: z
      .url({ protocol: /^https?$/ })
      .max(2048)
      .optional(),
  })
  .strict();

/*
 * iOS Shortcut hand-off. Both payloads are capped so the JSON body (the recipe JSON is itself
 * escaped inside it) stays under the app-wide 128 KB parser limit.
 */
export const importPageSchema = z
  .object({
    sourceUrl: z.url({ protocol: /^https?$/ }).max(2048, "URL is too long"),
    recipeJson: z.string().max(80_000, "That recipe is too large to import").optional(),
    text: z
      .string()
      .trim()
      .max(20_000, "That page has too much text to import")
      .optional()
      .transform((t) => t || undefined),
  })
  .strict()
  .refine((b) => b.recipeJson || (b.text && b.text.length >= 20), {
    message: "We couldn't find a recipe on that page",
  });

/*
 * Scanned-PDF import: the browser renders up to MAX_SCAN_PAGES pages to JPEG (long edge
 * ~1568px, which is all the vision model uses anyway) and sends them base64-encoded. The caps
 * keep the JSON body (base64 is 4/3 of the bytes) well under the Lambda Function URL's 6 MB
 * request limit and each image far under Bedrock's 3.75 MB image limit, and bound the AI cost
 * of a single import to a few thousand input tokens.
 */
export const MAX_SCAN_PAGES = 4;
export const MAX_SCAN_PAGE_BYTES = 1_000_000;
export const MAX_SCAN_TOTAL_BYTES = 3_000_000;
/** Body-parser limit for POST /recipes/import-pdf: the base64 payload plus JSON framing. */
export const SCAN_BODY_LIMIT_BYTES = Math.ceil(MAX_SCAN_TOTAL_BYTES / 3) * 4 + 4096;

const base64Length = (bytes: number) => Math.ceil(bytes / 3) * 4;

const scannedPageSchema = z
  .base64("Each page must be a base64-encoded JPEG")
  .max(base64Length(MAX_SCAN_PAGE_BYTES), "A page image is too large")
  .transform((s) => new Uint8Array(Buffer.from(s, "base64")))
  .refine((b) => b.length > 0 && b.length <= MAX_SCAN_PAGE_BYTES, "A page image is too large")
  .refine((b) => matchesMagicBytes(b, "image/jpeg"), "Each page must be a JPEG image")
  .transform((bytes): PageImage => ({ format: "jpeg", bytes }));

export const importScannedPdfSchema = z
  .object({
    pages: z
      .array(z.string())
      .min(1, "Add at least one page")
      .max(MAX_SCAN_PAGES, `Send at most ${MAX_SCAN_PAGES} pages`)
      // Checked on the encoded strings so an oversized body is refused before decoding it.
      .refine(
        (pages) => pages.reduce((n, p) => n + p.length, 0) <= base64Length(MAX_SCAN_TOTAL_BYTES),
        "That PDF is too large to read"
      )
      .pipe(z.array(scannedPageSchema)),
  })
  .strict();

export const listRecipesQuerySchema = z.object({
  q: text(100).optional(),
  folderId: z.uuid().optional(),
  isFavorite: z.enum(["true", "false"]).optional(),
  difficulty: text(100).optional(),
  cuisine: text(500).optional(),
  course: text(500).optional(),
  maxTotalTime: z.coerce.number().int().min(0).max(10_080).optional(),
});

export type CreateRecipeInput = z.infer<typeof createRecipeSchema>;
export type UpdateRecipeInput = z.infer<typeof updateRecipeSchema>;
