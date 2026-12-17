import fs from "node:fs";
import path from "node:path";
import cookieParser from "cookie-parser";
import express, { type Request, type Response } from "express";
import helmet from "helmet";
import morgan from "morgan";
import { env, isProduction } from "./config/env";
import { errorHandler } from "./middleware/error.middleware";
import { resolveClientIp } from "./middleware/clientIp.middleware";
import { requireSameOrigin } from "./middleware/origin.middleware";
import { rateLimit } from "./middleware/rateLimit.middleware";
import { apiRouter } from "./routes";

// Request URLs are attacker-controlled (CloudFront allows ~8 KB) and query strings carry
// users' search terms, so access logs record only a bounded path. Keeps a request flood from
// inflating CloudWatch ingestion ($0.50/GB) and keeps user data out of the logs.
morgan.token("path", (req: Request) => logPath(req.originalUrl ?? req.url ?? ""));
const ACCESS_LOG_FORMAT = ":method :path :status :res[content-length] - :response-time ms";

export function logPath(url: string): string {
  const path = url.split("?")[0];
  return path.length > 120 ? `${path.slice(0, 120)}…` : path;
}

/** Relative to /api. Parsed with a larger limit in routes/index.ts. */
const SCANNED_PDF_IMPORT_PATH = "/recipes/import-pdf";

const STATIC_DIR = process.env.STATIC_DIR ?? path.resolve(__dirname, "../public");
const GOOGLE_GSI = "https://accounts.google.com/gsi/";

/** Browser-facing S3 origin for presigned uploads (connect-src). */
function uploadOrigin(): string {
  const endpoint = env.S3_PUBLIC_ENDPOINT || env.S3_ENDPOINT;
  if (endpoint) return new URL(endpoint).origin;
  return `https://${env.IMAGE_BUCKET}.s3.${env.AWS_REGION}.amazonaws.com`;
}

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("etag", "strong");

  app.use(resolveClientIp);

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          "script-src": ["'self'", `${GOOGLE_GSI}client`],
          "style-src": ["'self'", "'unsafe-inline'", `${GOOGLE_GSI}style`],
          "img-src": ["'self'", "data:", "blob:", "https:"],
          "connect-src": ["'self'", GOOGLE_GSI, uploadOrigin()],
          "frame-src": [GOOGLE_GSI],
          "media-src": ["'self'", "data:"],
          "form-action": ["'self'"],
          "upgrade-insecure-requests": isProduction ? [] : null,
        },
      },
      // Google's sign-in popup needs to talk back to the opener window.
      crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
      strictTransportSecurity: isProduction
        ? { maxAge: 63072000, includeSubDomains: true, preload: false }
        : false,
    })
  );

  if (env.NODE_ENV !== "test") app.use(morgan(isProduction ? ACCESS_LOG_FORMAT : "dev"));

  // Recipes are text-only now (images go straight to S3), so bodies stay small. Scanned-PDF
  // import is the one exception: its route parses its own (capped) body after auth.
  const smallJson = express.json({ limit: "128kb" });
  app.use("/api", (req, res, next) =>
    req.method === "POST" && req.path === SCANNED_PDF_IMPORT_PATH
      ? next()
      : smallJson(req, res, next)
  );
  app.use("/api", cookieParser());
  app.use("/api", rateLimit({ name: "global", capacity: 120, refillPerSecond: 2 }));
  app.use("/api", requireSameOrigin);
  app.use("/api", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  app.use("/api", apiRouter);
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  // Built SPA (present in the container image; in local dev Vite serves the client instead).
  if (fs.existsSync(path.join(STATIC_DIR, "index.html"))) {
    app.use(
      "/assets",
      express.static(path.join(STATIC_DIR, "assets"), {
        immutable: true,
        maxAge: "1y",
        fallthrough: false,
      })
    );
    app.use(express.static(STATIC_DIR, { index: false, maxAge: "1h" }));
    // Client-side routes fall back to index.html, which must always be revalidated so a
    // deploy is picked up immediately.
    app.get(/^(?!\/api\/|\/images\/).*/, (req: Request, res: Response) => {
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(path.join(STATIC_DIR, "index.html"));
    });
  }

  app.use(errorHandler);
  return app;
}
