import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF defence in depth (on top of SameSite=Lax cookies): state-changing requests coming
 * from a browser must originate from our own site. Browsers always send Origin on
 * cross-origin and same-origin POST/PATCH/DELETE; Sec-Fetch-Site is checked as a fallback.
 * Requests with neither header are non-browser clients, which can't ride a victim's cookies.
 */
export function requireSameOrigin(req: Request, res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) return next();

  const origin = req.get("origin");
  const fetchSite = req.get("sec-fetch-site");
  const allowed = new URL(env.CLIENT_URL).origin;

  if (
    origin ? origin === allowed : !fetchSite || fetchSite === "same-origin" || fetchSite === "none"
  ) {
    return next();
  }
  res.status(403).json({ error: "Cross-site request blocked" });
}
