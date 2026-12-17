import express, { Router } from "express";
import { controllers } from "../container";
import { requireAuth } from "../middleware/auth.middleware";
import { rateLimit } from "../middleware/rateLimit.middleware";
import { validate } from "../middleware/validate";
import { signInSchema } from "../schemas/auth.schema";
import { createFolderSchema, moveFolderSchema, updateFolderSchema } from "../schemas/folder.schema";
import {
  createRecipeSchema,
  importRecipeSchema,
  importPageSchema,
  importScannedPdfSchema,
  importTextSchema,
  listRecipesQuerySchema,
  SCAN_BODY_LIMIT_BYTES,
  updateRecipeSchema,
} from "../schemas/recipe.schema";
import { createUploadSchema } from "../schemas/upload.schema";
import { updatePreferencesSchema, updateProfileSchema } from "../schemas/user.schema";

const { auth, user, recipe, folder, upload } = controllers;

// Token-bucket limits. capacity = burst size, refillPerSecond = sustained rate.
const signInLimit = rateLimit({ name: "signin", capacity: 10, refillPerSecond: 10 / 900 });
const writeLimit = rateLimit({ name: "write", keyBy: "user", capacity: 60, refillPerSecond: 1 });
const uploadLimit = rateLimit({
  name: "upload",
  keyBy: "user",
  capacity: 20,
  refillPerSecond: 0.5,
});
const importLimit = rateLimit({
  name: "import",
  keyBy: "user",
  capacity: 3,
  refillPerSecond: 1 / 20,
});

export const apiRouter = Router();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
apiRouter.param("id", (_req, res, next, id) => {
  if (typeof id === "string" && UUID.test(id)) return next();
  res.status(404).json({ error: "Not found" });
});

// --- Auth (public) ---
apiRouter.get("/auth/config", auth.config);
apiRouter.get("/auth/nonce", signInLimit, auth.nonce);
apiRouter.post("/auth/sign-in", signInLimit, validate(signInSchema), auth.signIn);
apiRouter.post("/auth/logout", auth.logout);

// Everything below requires a session.
apiRouter.use(requireAuth);
apiRouter.use((req, res, next) => (req.method === "GET" ? next() : writeLimit(req, res, next)));

// --- Current user ---
apiRouter.get("/me", user.me);
apiRouter.patch("/me", validate(updateProfileSchema), user.updateProfile);
apiRouter.patch("/me/preferences", validate(updatePreferencesSchema), user.updatePreferences);
apiRouter.post("/me/sign-out-everywhere", user.signOutEverywhere);
apiRouter.delete("/me", user.deleteAccount);

// --- Uploads ---
apiRouter.post("/uploads", uploadLimit, validate(createUploadSchema), upload.create);

// --- Recipes ---
apiRouter.get("/recipes", validate(listRecipesQuerySchema, "query"), recipe.list);
apiRouter.post("/recipes/import", importLimit, validate(importRecipeSchema), recipe.importFromUrl);
apiRouter.post(
  "/recipes/import-text",
  importLimit,
  validate(importTextSchema),
  recipe.importFromText
);
apiRouter.post(
  "/recipes/import-page",
  importLimit,
  validate(importPageSchema),
  recipe.importFromPage
);
// Scanned PDFs: the app-wide 128 KB JSON parser skips this path (see app.ts); its larger body is
// parsed here, only after auth and the import rate limit, and is never stored.
apiRouter.post(
  "/recipes/import-pdf",
  importLimit,
  express.json({ limit: SCAN_BODY_LIMIT_BYTES }),
  validate(importScannedPdfSchema),
  recipe.importFromScannedPdf
);
apiRouter.post("/recipes", validate(createRecipeSchema), recipe.create);
apiRouter.get("/recipes/:id", recipe.get);
apiRouter.patch("/recipes/:id", validate(updateRecipeSchema), recipe.update);
apiRouter.delete("/recipes/:id", recipe.delete);

// --- Folders ---
apiRouter.get("/folders", folder.list);
apiRouter.post("/folders", validate(createFolderSchema), folder.create);
apiRouter.get("/folders/:id", folder.get);
apiRouter.get("/folders/:id/children", folder.getChildren);
apiRouter.patch("/folders/:id", validate(updateFolderSchema), folder.update);
apiRouter.patch("/folders/:id/move", validate(moveFolderSchema), folder.move);
apiRouter.delete("/folders/:id", folder.delete);
