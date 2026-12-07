import type { NextFunction, Request, Response } from "express";
import { isLambda } from "../config/env";

/**
 * Resolves the real client IP for rate limiting. Behind CloudFront the socket address is a
 * CloudFront edge, and X-Forwarded-For's left-most entry is client-controlled (spoofable).
 * CloudFront-Viewer-Address is set by CloudFront itself, and the Function URL only accepts
 * IAM-signed requests from our distribution (Origin Access Control), so on Lambda it can be
 * trusted. Locally we use the socket address.
 */
export function resolveClientIp(req: Request, _res: Response, next: NextFunction): void {
  let ip = req.socket.remoteAddress ?? "unknown";
  if (isLambda) {
    const viewer = req.get("cloudfront-viewer-address");
    if (viewer) ip = viewer.slice(0, viewer.lastIndexOf(":")) || viewer;
  }
  Object.defineProperty(req, "ip", { value: ip, configurable: true });
  next();
}
