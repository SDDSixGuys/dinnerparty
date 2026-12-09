import { z } from "zod";
import { ALARM_SOUNDS } from "../models/User";

export const updatePreferencesSchema = z
  .object({
    theme: z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/, "Invalid theme"),
    fontSize: z.enum(["smallest", "small", "default", "large", "largest"]),
    measurementSystem: z.enum(["metric", "imperial"]),
    defaultServings: z.number().int().min(1).max(100),
    alarmSound: z.enum(ALARM_SOUNDS),
    alarmVolume: z.number().int().min(0).max(100),
  })
  .partial()
  .strict();

export const updateProfileSchema = z
  .object({ displayName: z.string().trim().min(1).max(50) })
  .partial()
  .strict();
