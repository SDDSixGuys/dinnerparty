import { describe, expect, it } from "vitest";
import { TokenBucket } from "../../src/lib/rateLimit/TokenBucket";
import { RateLimiter } from "../../src/lib/rateLimit/RateLimiter";

function clock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

describe("TokenBucket", () => {
  it("allows a burst up to capacity, then rejects", () => {
    const c = clock();
    const b = new TokenBucket({ capacity: 3, refillPerSecond: 1, now: c.now });
    expect([b.tryRemove(), b.tryRemove(), b.tryRemove(), b.tryRemove()]).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  it("refills continuously at the configured rate without exceeding capacity", () => {
    const c = clock();
    const b = new TokenBucket({ capacity: 2, refillPerSecond: 2, now: c.now });
    b.tryRemove(2);
    c.advance(250);
    expect(b.tryRemove()).toBe(false);
    c.advance(250);
    expect(b.tryRemove()).toBe(true);
    c.advance(60_000);
    expect(b.available).toBe(2);
  });

  it("reports wait time until enough tokens exist", () => {
    const c = clock();
    const b = new TokenBucket({ capacity: 1, refillPerSecond: 0.5, now: c.now });
    b.tryRemove();
    expect(b.msUntilAvailable()).toBe(2000);
  });

  it("ignores a clock that goes backwards", () => {
    const c = clock(10_000);
    const b = new TokenBucket({ capacity: 1, refillPerSecond: 1, now: c.now });
    b.tryRemove();
    c.advance(-5000);
    expect(b.tryRemove()).toBe(false);
  });

  it("rejects invalid configuration", () => {
    expect(() => new TokenBucket({ capacity: 0, refillPerSecond: 1 })).toThrow(RangeError);
  });
});

describe("RateLimiter", () => {
  it("isolates keys", () => {
    const c = clock();
    const rl = new RateLimiter({ capacity: 1, refillPerSecond: 1 }, { now: c.now });
    expect(rl.consume("a").allowed).toBe(true);
    expect(rl.consume("a").allowed).toBe(false);
    expect(rl.consume("b").allowed).toBe(true);
  });

  it("bounds memory by evicting least-recently-used keys", () => {
    const c = clock();
    const rl = new RateLimiter({ capacity: 1, refillPerSecond: 1 }, { maxKeys: 3, now: c.now });
    for (const k of ["a", "b", "c", "d", "e"]) rl.consume(k);
    expect(rl.size).toBe(3);
  });

  it("returns a retry hint when limited", () => {
    const c = clock();
    const rl = new RateLimiter({ capacity: 1, refillPerSecond: 0.1 }, { now: c.now });
    rl.consume("x");
    const r = rl.consume("x");
    expect(r.allowed).toBe(false);
    expect(r.retryAfterMs).toBe(10_000);
  });
});
