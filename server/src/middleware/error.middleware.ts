import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors/AppError";

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message, ...(err.code && { code: err.code }) });
    return;
  }

  // Body-parser errors (malformed JSON, oversized payload) carry an HTTP status.
  const status = (err as { status?: number; type?: string })?.status;
  if (typeof status === "number" && status >= 400 && status < 500) {
    res.status(status).json({ error: status === 413 ? "Request too large" : "Invalid request" });
    return;
  }

  // Never leak internals to the client; log enough to debug from CloudWatch.
  console.error(
    JSON.stringify({
      level: "error",
      msg: "Unhandled error",
      method: req.method,
      path: req.path.slice(0, 120),
      error:
        err instanceof Error
          ? { name: err.name, message: err.message, stack: err.stack }
          : String(err),
    })
  );
  res.status(500).json({ error: "Internal server error" });
}
