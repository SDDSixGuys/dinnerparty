import { ApiError } from "../api/http";
import { RateLimitedError } from "./rateLimit/TokenBucket";

/** A message that's safe and useful to show in a toast. */
export function errorMessage(
  err: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (err instanceof ApiError || err instanceof RateLimitedError) return err.message;
  if (err instanceof TypeError) return "Couldn't reach dinnerparty. Check your connection.";
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
