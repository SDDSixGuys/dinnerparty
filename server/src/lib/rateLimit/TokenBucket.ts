export interface TokenBucketOptions {
  /** Maximum tokens the bucket can hold (the allowed burst size). */
  capacity: number;
  /** Tokens added per second (the sustained rate). */
  refillPerSecond: number;
  /** Injectable clock for deterministic tests. Returns milliseconds. */
  now?: () => number;
}

/**
 * Classic token bucket: tokens refill continuously at `refillPerSecond` up to `capacity`;
 * each request spends tokens and is rejected when the bucket can't cover it. Allows short
 * bursts while enforcing a long-run average rate. Refill is computed lazily on access, so
 * an idle bucket costs nothing.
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

  /** Spends `cost` tokens if available. Returns whether the request is allowed. */
  tryRemove(cost = 1): boolean {
    this.refill();
    if (this.tokens >= cost) {
      this.tokens -= cost;
      return true;
    }
    return false;
  }

  /** Milliseconds until `cost` tokens will be available (0 if available now). */
  msUntilAvailable(cost = 1): number {
    this.refill();
    if (this.tokens >= cost) return 0;
    return Math.ceil(((cost - this.tokens) / this.refillPerSecond) * 1000);
  }

  get available(): number {
    this.refill();
    return this.tokens;
  }

  /** True when the bucket has fully refilled, i.e. it holds no state worth keeping. */
  get isFull(): boolean {
    return this.available >= this.capacity;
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
