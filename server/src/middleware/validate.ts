import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";

type Source = "body" | "query";

/** Validates and replaces req.body / req.query with the parsed (stripped, coerced) result. */
export function validate(schema: ZodType, source: Source = "body") {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(source === "body" ? (req.body ?? {}) : req.query);
    if (!result.success) {
      const issue = result.error.issues[0];
      const path = issue?.path.length ? `${issue.path.join(".")}: ` : "";
      res.status(400).json({ error: `${path}${issue?.message ?? "Invalid request"}` });
      return;
    }
    if (source === "body") {
      req.body = result.data;
    } else {
      // Express 5 exposes req.query as a getter; shadow it with the parsed value.
      Object.defineProperty(req, "query", { value: result.data, writable: true });
    }
    next();
  };
}
