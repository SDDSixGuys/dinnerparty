import { z } from "zod";

export const signInSchema = z
  .object({
    provider: z.string().min(1).max(32),
    credential: z.string().min(1).max(8192),
  })
  .strict();
