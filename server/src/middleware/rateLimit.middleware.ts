import type { NextFunction, Request, Response } from "express";
import { ipKey } from "../lib/rateLimit/ipKey";
import { RateLimiter } from "../lib/rateLimit/RateLimiter";
import type { TokenBucketOptions } from "../lib/rateLimit/TokenBucket";

type KeyStrategy = "ip" | "user";

interface RateLimitMiddlewareOptions extends Omit<TokenBucketOptions, "now"> {
  /** Bucket namespace, so different limiters don't share keys. */
  name: string;
  /** "user" falls back to IP for unauthenticated requests. */
  keyBy?: KeyStrategy;
  cost?: number;
}

/** Express middleware backed by a token-bucket RateLimiter. Responds 429 with Retry-After. */
export function rateLimit({ name, keyBy = "ip", cost = 1, ...bucket }: RateLimitMiddlewareOptions) {
  const limiter = new RateLimiter(bucket);

  return (req: Request, res: Response, next: NextFunction): void => {
    const key =
      keyBy === "user" && req.user
        ? `${name}:u:${req.user.userId}`
        : `${name}:ip:${ipKey(req.ip ?? "unknown")}`;
    const result = limiter.consume(key, cost);

    res.setHeader(
      "RateLimit-Policy",
      `${bucket.capacity};w=${Math.round(bucket.capacity / bucket.refillPerSecond)}`
    );
    res.setHeader("RateLimit-Remaining", String(result.remaining));

    if (!result.allowed) {
      res.setHeader("Retry-After", String(Math.ceil(result.retryAfterMs / 1000)));
      res.status(429).json({ error: "Too many requests, please slow down" });
      return;
    }
    next();
  };
}
