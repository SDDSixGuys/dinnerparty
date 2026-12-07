import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http, { type IncomingMessage } from "node:http";
import https from "node:https";
import { isIP, type LookupFunction } from "node:net";
import type { Readable } from "node:stream";
import zlib from "node:zlib";
import { ValidationError } from "../../errors/AppError";
import { isBlockedAddress } from "./addressPolicy";
import type { FetchedPage, PageFetcher } from "./types";

export type FetchFailure =
  | "site_blocked"
  | "blocked"
  | "invalid"
  | "http"
  | "network"
  | "timeout"
  | "too_large"
  | "not_html";

/** A user-facing fetch failure. Messages are safe to show; details are logged server-side. */
export class PageFetchError extends ValidationError {
  constructor(
    public readonly reason: FetchFailure,
    message: string
  ) {
    super(message);
  }
}

/** Statuses sites use to refuse automated clients (auth walls, bot protection, rate limits). */
const SITE_REFUSED_STATUSES = new Set([401, 403, 429, 451]);

const blocked = () => new PageFetchError("blocked", "That address isn't allowed");

/** Raised inside the DNS hook; recognised by identity when the socket error surfaces. */
class BlockedAddressError extends Error {}

/**
 * DNS lookup used by the socket itself. Validating here (rather than resolving, checking and
 * then fetching) means the address we vet is exactly the one we connect to, which defeats
 * DNS rebinding. Any disallowed address in the answer rejects the whole host.
 */
const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(
    hostname,
    { all: true, family: options.family ?? 0, hints: options.hints },
    (err, addresses) => {
      if (err) return callback(err, "", 0);
      const list: LookupAddress[] = addresses;
      if (!list.length || list.some((a) => isBlockedAddress(a.address))) {
        return callback(new BlockedAddressError(hostname), "", 0);
      }
      if (options.all) return callback(null, list);
      callback(null, list[0].address, list[0].family);
    }
  );
};

export interface SafeFetcherOptions {
  userAgent: string;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/** SSRF-hardened HTML downloader for user-supplied URLs. */
export class SafeFetcher implements PageFetcher {
  private readonly timeoutMs: number;
  private readonly maxBytes: number;
  private readonly maxRedirects: number;

  constructor(private readonly options: SafeFetcherOptions) {
    this.timeoutMs = options.timeoutMs ?? 10_000;
    this.maxBytes = options.maxBytes ?? 3 * 1024 * 1024;
    this.maxRedirects = options.maxRedirects ?? 3;
  }

  /** Static URL checks; the resolved IP is checked separately at connect time. */
  static validateUrl(raw: string | URL): URL {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      throw new PageFetchError("invalid", "That doesn't look like a valid link");
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") throw blocked();
    if (url.username || url.password) throw blocked();
    if (url.port && url.port !== "80" && url.port !== "443") throw blocked();
    // Node skips the lookup hook for IP literals, so those are checked here. WHATWG URL
    // parsing has already normalised tricks like "2130706433" or "0x7f.1" to dotted form.
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (isIP(host) && isBlockedAddress(host)) throw blocked();
    if (!host || host === "localhost" || host.endsWith(".localhost")) throw blocked();
    url.hash = "";
    return url;
  }

  async fetch(rawUrl: string): Promise<FetchedPage> {
    const signal = AbortSignal.timeout(this.timeoutMs);
    let url = SafeFetcher.validateUrl(rawUrl);
    try {
      for (let hop = 0; ; hop++) {
        const res = await this.request(url, signal);
        const status = res.statusCode ?? 0;

        if (REDIRECT_STATUSES.has(status)) {
          res.resume();
          const location = res.headers.location;
          if (!location || hop >= this.maxRedirects) {
            throw new PageFetchError("http", "That page redirects too many times");
          }
          url = SafeFetcher.validateUrl(new URL(location, url));
          continue;
        }
        if (SITE_REFUSED_STATUSES.has(status)) {
          res.resume();
          // The site deliberately refuses automated requests (bot protection). We respect that
          // rather than disguising the importer; the client offers pasting the recipe instead.
          const err = new PageFetchError(
            "site_blocked",
            "This site doesn't allow automatic imports. Copy the recipe from the page and paste it here instead."
          );
          err.code = "SITE_BLOCKED";
          throw err;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          throw new PageFetchError("http", `Couldn't load that page (HTTP ${status})`);
        }

        const contentType = String(res.headers["content-type"] ?? "").toLowerCase();
        if (!/^\s*(?:text\/html|application\/xhtml\+xml)\b/.test(contentType)) {
          res.resume();
          throw new PageFetchError("not_html", "That link doesn't point to a web page");
        }
        const declared = Number(res.headers["content-length"]);
        if (Number.isFinite(declared) && declared > this.maxBytes) {
          res.resume();
          throw new PageFetchError("too_large", "That page is too large to import");
        }

        const body = await this.readBody(res);
        return { url: url.href, html: decodeBody(body, contentType) };
      }
    } catch (err) {
      if (err instanceof PageFetchError) throw err;
      if (signal.aborted) throw new PageFetchError("timeout", "That page took too long to load");
      if (err instanceof BlockedAddressError) throw blocked();
      console.warn("recipe import fetch failed", { host: url.host, error: String(err) });
      throw new PageFetchError("network", "Couldn't load that page");
    }
  }

  private request(url: URL, signal: AbortSignal): Promise<IncomingMessage> {
    const transport = url.protocol === "https:" ? https : http;
    return new Promise((resolve, reject) => {
      const req = transport.request(
        url,
        {
          method: "GET",
          // A fresh agent per request: no pooled sockets, so every connection runs safeLookup.
          agent: false,
          lookup: safeLookup,
          signal,
          headers: {
            "User-Agent": this.options.userAgent,
            Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
            "Accept-Encoding": "gzip, deflate, br",
            "Accept-Language": "en;q=0.9, *;q=0.5",
          },
        },
        resolve
      );
      req.on("error", reject);
      req.end();
    });
  }

  /** Streams (and decompresses) the body, aborting once it exceeds maxBytes. */
  private async readBody(res: IncomingMessage): Promise<Buffer> {
    const encoding = String(res.headers["content-encoding"] ?? "identity")
      .trim()
      .toLowerCase();
    let stream: Readable = res;
    if (encoding === "gzip" || encoding === "x-gzip") stream = res.pipe(zlib.createGunzip());
    else if (encoding === "deflate") stream = res.pipe(zlib.createInflate());
    else if (encoding === "br") stream = res.pipe(zlib.createBrotliDecompress());
    else if (encoding !== "identity" && encoding !== "") {
      res.resume();
      throw new PageFetchError("network", "Couldn't load that page");
    }
    if (stream !== res) res.on("error", (err) => stream.destroy(err));

    const chunks: Buffer[] = [];
    let total = 0;
    try {
      for await (const chunk of stream) {
        const buf = chunk as Buffer;
        total += buf.length;
        // Counted after decompression, so a small gzip bomb can't blow past the cap.
        if (total > this.maxBytes)
          throw new PageFetchError("too_large", "That page is too large to import");
        chunks.push(buf);
      }
    } finally {
      if (total > this.maxBytes || !res.complete) {
        stream.destroy();
        res.destroy();
      }
    }
    return Buffer.concat(chunks);
  }
}

/** Decodes using the header charset, then a <meta> declaration, then UTF-8. */
export function decodeBody(body: Buffer, contentType: string): string {
  let charset = /charset\s*=\s*["']?([\w.:-]+)/i.exec(contentType)?.[1];
  if (!charset) {
    const head = body.subarray(0, 4096).toString("latin1");
    charset =
      /<meta[^>]+charset\s*=\s*["']?([\w.:-]+)/i.exec(head)?.[1] ??
      (body[0] === 0xef && body[1] === 0xbb && body[2] === 0xbf ? "utf-8" : undefined);
  }
  try {
    return new TextDecoder(charset ?? "utf-8").decode(body);
  } catch {
    return new TextDecoder("utf-8").decode(body);
  }
}
