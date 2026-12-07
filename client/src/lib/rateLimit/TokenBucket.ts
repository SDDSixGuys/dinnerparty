export interface TokenBucketOptions {
  /** Maximum tokens the bucket can hold (the allowed burst size). */
  capacity: number;
  /** Tokens added per second (the sustained rate). */
  refillPerSecond: number;
  /** Injectable clock for deterministic tests. Returns milliseconds. */
  now?: () => number;
}

/**
 * Token bucket (mirrors server/src/lib/rateLimit/TokenBucket.ts). Tokens refill continuously
 * up to `capacity`; each request spends tokens. On the client it smooths bursts — e.g.
 * search-as-you-type or rapid double clicks — before they ever reach the server's limiter.
 */
export class TokenBucket {
  readonly capacity: number;
  readonly refillPerSecond: number;
  private tokens: number;
  private lastRefill: number;
  private readonly now: () => number;

  constructor({ capacity, refillPerSecond, now = Date.now }: TokenBucketOptions) {
    if (!(capacity > 0) || !(refillPerSecond > 0)) {
      throw new RangeError("capacity and refillPerSecond must be positive");
    }
    this.capacity = capacity;
    this.refillPerSecond = refillPerSecond;
    this.now = now;
    this.tokens = capacity;
    this.lastRefill = now();
  }

  tryRemove(cost = 1): boolean {
    this.refill();
    if (this.tokens >= cost) {
      this.tokens -= cost;
      return true;
    }
    return false;
  }

  msUntilAvailable(cost = 1): number {
    this.refill();
    if (this.tokens >= cost) return 0;
    return Math.ceil(((cost - this.tokens) / this.refillPerSecond) * 1000);
  }

  /**
   * Waits (without busy-looping) until `cost` tokens are available, then spends them.
   * Rejects if the wait would exceed `maxWaitMs`, so the UI never hangs silently.
   */
  async take(cost = 1, maxWaitMs = 10_000): Promise<void> {
    for (;;) {
      if (this.tryRemove(cost)) return;
      const wait = this.msUntilAvailable(cost);
      if (wait > maxWaitMs) throw new RateLimitedError(wait);
      await new Promise((r) => setTimeout(r, wait));
    }
  }

  private refill(): void {
    const now = this.now();
    const elapsedSec = Math.max(0, now - this.lastRefill) / 1000;
    if (elapsedSec > 0) {
      this.tokens = Math.min(this.capacity, this.tokens + elapsedSec * this.refillPerSecond);
      this.lastRefill = now;
    }
  }
}

export class RateLimitedError extends Error {
  readonly retryAfterMs: number;
  constructor(retryAfterMs: number) {
    super("You're doing that too quickly. Please wait a moment and try again.");
    this.name = "RateLimitedError";
    this.retryAfterMs = retryAfterMs;
  }
}
