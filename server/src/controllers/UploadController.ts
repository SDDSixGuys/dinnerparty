import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { ServiceUnavailableError, TooManyRequestsError } from "../errors/AppError";
import type { QuotaRepository } from "../repositories/QuotaRepository";
import type { ImageService } from "../services/ImageService";

/** Durable cap on presigned uploads per user per day (bounds S3 storage abuse). */
const DAILY_UPLOADS_PER_USER = 300;
export const GLOBAL_UPLOAD_SCOPE = "upload#global";

export class UploadController {
  constructor(
    private readonly images: ImageService,
    private readonly quotas: Pick<QuotaRepository, "tryConsume" | "refund">,
    private readonly globalDailyLimit: number = env.UPLOAD_DAILY_LIMIT_GLOBAL
  ) {}

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.userId;
      const userScope = `upload#${userId}`;
      if (!(await this.quotas.tryConsume(userScope, DAILY_UPLOADS_PER_USER))) {
        throw new TooManyRequestsError("Daily photo upload limit reached. Try again tomorrow.");
      }
      // Global cap: many free accounts together still can't grow S3 without bound.
      if (!(await this.quotas.tryConsume(GLOBAL_UPLOAD_SCOPE, this.globalDailyLimit))) {
        await this.quotas.refund(userScope);
        throw new ServiceUnavailableError(
          "Photo uploads are paused for today. You can still save the recipe without a photo."
        );
      }
      const uploads = await this.images.createUploads(
        userId,
        req.body.purpose,
        req.body.contentType
      );
      res.setHeader("Cache-Control", "no-store");
      res.status(201).json({ uploads });
    } catch (err) {
      next(err);
    }
  };
}
