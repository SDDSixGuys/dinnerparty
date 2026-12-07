import { TokenBucket, type TokenBucketOptions } from "./TokenBucket";

export interface RateLimitResult {
  allowed: boolean;
  /** Milliseconds the caller should wait before retrying (0 when allowed). */
  retryAfterMs: number;
  remaining: number;
}

/**
 * Keeps one TokenBucket per key (client IP, user id, ...). The map is bounded: when it
 * exceeds `maxKeys`, the least-recently-used buckets are evicted (Map preserves insertion
 * order, and we re-insert on access), so a flood of unique keys can't exhaust memory.
 *
 * Note: state is per process. On Lambda each concurrent instance has its own buckets, so
 * the effective global limit is roughly `limit × concurrency`. That's why the function's
 * reserved concurrency is capped in the infra template, and why spend-sensitive operations
 * (AI imports) are additionally guarded by durable DynamoDB quotas.
 */
export class RateLimiter {
  private readonly buckets = new Map<string, TokenBucket>();
  private readonly maxKeys: number;
  private readonly now?: () => number;

  constructor(
    private readonly options: Omit<TokenBucketOptions, "now">,
    { maxKeys = 10_000, now }: { maxKeys?: number; now?: () => number } = {}
  ) {
    this.maxKeys = maxKeys;
    this.now = now;
  }

  consume(key: string, cost = 1): RateLimitResult {
    let bucket = this.buckets.get(key);
    if (bucket) {
      this.buckets.delete(key);
    } else {
      bucket = new TokenBucket({ ...this.options, ...(this.now && { now: this.now }) });
    }
    this.buckets.set(key, bucket);
    this.evict();

    const allowed = bucket.tryRemove(cost);
    return {
      allowed,
      retryAfterMs: allowed ? 0 : bucket.msUntilAvailable(cost),
      remaining: Math.floor(bucket.available),
    };
  }

  get size(): number {
    return this.buckets.size;
  }

  private evict(): void {
    if (this.buckets.size <= this.maxKeys) return;
    // First drop buckets that have refilled completely (they carry no information)...
    for (const [k, b] of this.buckets) {
      if (this.buckets.size <= this.maxKeys) return;
      if (b.isFull) this.buckets.delete(k);
    }
    // ...then the least recently used.
    for (const k of this.buckets.keys()) {
      if (this.buckets.size <= this.maxKeys) return;
      this.buckets.delete(k);
    }
  }
}
