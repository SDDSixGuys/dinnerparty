import { RateLimitedError, TokenBucket } from "../lib/rateLimit/TokenBucket";

const API_BASE = import.meta.env.VITE_API_URL || "";
const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export class ApiError extends Error {
  readonly status: number;
  /** Machine-readable reason from the server, when it sends one (e.g. "SITE_BLOCKED"). */
  readonly code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export interface RequestOptions extends RequestInit {
  /** Tokens this request costs against the client-side limiter (default 1). */
  cost?: number;
}

/**
 * Single gateway for every backend call. Responsibilities:
 *  - client-side token-bucket throttling (smooths bursts before they hit the server limiter)
 *  - retries once on 429 honouring Retry-After
 *  - x-amz-content-sha256 on writes: CloudFront signs requests to the Lambda origin (OAC)
 *    and Lambda requires the payload hash for request bodies
 *  - consistent error type (ApiError) and 401 notification for session expiry
 */
export class HttpClient {
  private readonly bucket: TokenBucket;
  private unauthorizedHandler?: () => void;

  constructor(bucket = new TokenBucket({ capacity: 20, refillPerSecond: 5 })) {
    this.bucket = bucket;
  }

  onUnauthorized(handler: () => void): void {
    this.unauthorizedHandler = handler;
  }

  async json<T>(path: string, { cost = 1, ...init }: RequestOptions = {}): Promise<T> {
    await this.bucket.take(cost);
    const res = await this.send(path, init);

    if (res.status === 429) {
      const retryAfter = Number(res.headers.get("Retry-After")) || 2;
      if (retryAfter > 10) throw new RateLimitedError(retryAfter * 1000);
      await new Promise((r) => setTimeout(r, retryAfter * 1000));
      return this.parse<T>(await this.send(path, init));
    }
    return this.parse<T>(res);
  }

  private async send(path: string, init: RequestInit): Promise<Response> {
    const method = (init.method ?? "GET").toUpperCase();
    const headers = new Headers(init.headers);
    if (init.body !== undefined) headers.set("Content-Type", "application/json");
    if (UNSAFE.has(method)) {
      headers.set(
        "x-amz-content-sha256",
        await sha256Hex(typeof init.body === "string" ? init.body : "")
      );
    }
    return fetch(`${API_BASE}${path}`, { ...init, method, headers, credentials: "include" });
  }

  private async parse<T>(res: Response): Promise<T> {
    if (res.status === 401) this.unauthorizedHandler?.();
    if (res.status === 204) return undefined as T;

    const text = await res.text();
    let data: unknown = undefined;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        throw new ApiError(
          res.status,
          res.ok ? "Unexpected response from server" : `Request failed (${res.status})`
        );
      }
    }
    if (!res.ok) {
      const body = data as { error?: string; code?: string } | undefined;
      throw new ApiError(res.status, body?.error ?? `Request failed (${res.status})`, body?.code);
    }
    return data as T;
  }
}

async function sha256Hex(body: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const httpClient = new HttpClient();
