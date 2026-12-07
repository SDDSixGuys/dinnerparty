import { describe, expect, it, vi } from "vitest";
import { logPath } from "../../src/app";
import { GLOBAL_UPLOAD_SCOPE, UploadController } from "../../src/controllers/UploadController";
import { ServiceUnavailableError } from "../../src/errors/AppError";
import { ipKey } from "../../src/lib/rateLimit/ipKey";
import type { ImageService } from "../../src/services/ImageService";

describe("ipKey", () => {
  it("buckets IPv6 clients by /64 and leaves IPv4 alone", () => {
    expect(ipKey("203.0.113.9")).toBe("203.0.113.9");
    expect(ipKey("2001:db8:1:2:aaaa::1")).toBe("2001:db8:1:2::/64");
    expect(ipKey("2001:db8:1:2:ffff:ffff:ffff:ffff")).toBe("2001:db8:1:2::/64");
    expect(ipKey("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(ipKey("::ffff:198.51.100.7")).toBe("198.51.100.7");
  });
});

describe("access log path", () => {
  it("drops the query string and bounds attacker-controlled length", () => {
    expect(logPath("/api/recipes?q=secret+search")).toBe("/api/recipes");
    expect(logPath(`/${"a".repeat(8000)}`).length).toBeLessThanOrEqual(121);
  });
});

describe("UploadController global cap", () => {
  function setup(globalLimit: number) {
    const used = new Map<string, number>();
    const quotas = {
      tryConsume: vi.fn(async (scope: string, limit: number) => {
        const n = used.get(scope) ?? 0;
        if (n >= limit) return false;
        used.set(scope, n + 1);
        return true;
      }),
      refund: vi.fn(async (scope: string) => {
        used.set(scope, (used.get(scope) ?? 1) - 1);
      }),
    };
    const images = { createUploads: vi.fn(async () => []) } as unknown as ImageService;
    const controller = new UploadController(images, quotas, globalLimit);
    const call = async (userId: string) => {
      const next = vi.fn();
      const res = { setHeader: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn() };
      await controller.create(
        { user: { userId }, body: { purpose: "recipe", contentType: "image/webp" } } as never,
        res as never,
        next
      );
      return next.mock.calls[0]?.[0] as unknown;
    };
    return { call, used };
  }

  it("stops presigning once the daily global cap is reached, refunding the user", async () => {
    const { call, used } = setup(2);
    expect(await call("a")).toBeUndefined();
    expect(await call("b")).toBeUndefined();
    expect(await call("c")).toBeInstanceOf(ServiceUnavailableError);
    expect(used.get(GLOBAL_UPLOAD_SCOPE)).toBe(2);
    expect(used.get("upload#c")).toBe(0);
  });
});
