import { z } from "zod";

export const createUploadSchema = z
  .object({
    purpose: z.enum(["recipe", "step"]),
    contentType: z.enum(["image/webp", "image/jpeg"]),
  })
  .strict();
