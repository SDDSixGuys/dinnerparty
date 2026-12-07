import { z } from "zod";

const name = z
  .string()
  .trim()
  .min(1, "Folder name is required")
  .max(100, "Folder name must be 100 characters or fewer");
const color = z
  .string()
  .regex(/^(#[0-9a-fA-F]{3,8})?$/, "Color must be a hex value")
  .optional();
const icon = z.string().max(50).optional();

export const createFolderSchema = z
  .object({ name, color, icon, parentId: z.uuid().nullable().optional() })
  .strict();

export const updateFolderSchema = z
  .object({
    name: name.optional(),
    color,
    icon,
    sortOrder: z.number().int().min(0).max(10_000).optional(),
  })
  .strict();

export const moveFolderSchema = z.object({ newParentId: z.uuid().nullable() }).strict();
