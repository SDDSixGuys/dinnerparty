import { afterEach, describe, expect, it, vi } from "vitest";
import { RateLimitedError, TokenBucket } from "./TokenBucket";

function clock(start = 0) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

describe("TokenBucket", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("rejects non-positive configuration", () => {
    expect(() => new TokenBucket({ capacity: 0, refillPerSecond: 1 })).toThrow(RangeError);
    expect(() => new TokenBucket({ capacity: 1, refillPerSecond: -1 })).toThrow(RangeError);
  });

  it("allows a burst up to capacity, then refuses", () => {
    const c = clock();
    const bucket = new TokenBucket({ capacity: 3, refillPerSecond: 1, now: c.now });
    expect(bucket.tryRemove()).toBe(true);
    expect(bucket.tryRemove()).toBe(true);
    expect(bucket.tryRemove()).toBe(true);
    expect(bucket.tryRemove()).toBe(false);
  });

  it("refills continuously over time", () => {
    const c = clock();
    const bucket = new TokenBucket({ capacity: 2, refillPerSecond: 2, now: c.now });
    bucket.tryRemove(2);
    c.advance(250);
    expect(bucket.tryRemove()).toBe(false);
    c.advance(250);
    expect(bucket.tryRemove()).toBe(true);
  });

  it("never refills past capacity", () => {
    const c = clock();
    const bucket = new TokenBucket({ capacity: 2, refillPerSecond: 10, now: c.now });
    c.advance(60_000);
    expect(bucket.tryRemove(2)).toBe(true);
    expect(bucket.tryRemove()).toBe(false);
  });

  it("ignores a clock that goes backwards", () => {
    const c = clock(10_000);
    const bucket = new TokenBucket({ capacity: 1, refillPerSecond: 1, now: c.now });
    bucket.tryRemove();
    c.advance(-5_000);
    expect(bucket.tryRemove()).toBe(false);
  });

  it("reports how long until enough tokens are available", () => {
    const c = clock();
    const bucket = new TokenBucket({ capacity: 5, refillPerSecond: 2, now: c.now });
    expect(bucket.msUntilAvailable()).toBe(0);
    bucket.tryRemove(5);
    expect(bucket.msUntilAvailable(1)).toBe(500);
    expect(bucket.msUntilAvailable(3)).toBe(1500);
  });

  it("take() waits for a refill instead of failing", async () => {
    vi.useFakeTimers();
    const bucket = new TokenBucket({ capacity: 1, refillPerSecond: 1, now: () => Date.now() });
    await bucket.take();

    let done = false;
    const pending = bucket.take().then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(500);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(500);
    await pending;
    expect(done).toBe(true);
  });

  it("take() rejects when the wait would exceed maxWaitMs", async () => {
    const c = clock();
    const bucket = new TokenBucket({ capacity: 10, refillPerSecond: 1, now: c.now });
    bucket.tryRemove(10);
    const error = await bucket.take(5, 1_000).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RateLimitedError);
    expect((error as RateLimitedError).retryAfterMs).toBe(5_000);
  });
});
