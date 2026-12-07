import { randomUUID } from "node:crypto";
import {
  CopyObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { s3Client, s3PresignClient } from "../config/aws";
import { env } from "../config/env";
import { ValidationError } from "../errors/AppError";
import type { ImageRef } from "../models";

export type UploadPurpose = "recipe" | "step";
export type UploadVariant = "full" | "thumb";
export type ImageContentType = "image/webp" | "image/jpeg";

export interface PresignedUpload {
  variant: UploadVariant;
  key: string;
  url: string;
  fields: Record<string, string>;
  maxBytes: number;
  /** Longest edge, in px, the client should resize to before uploading. */
  maxDimension: number;
}

/** Client-side targets. Server limits leave headroom over what the client produces. */
const VARIANTS: Record<UploadVariant, { maxBytes: number; maxDimension: number }> = {
  full: { maxBytes: 2 * 1024 * 1024, maxDimension: 1600 },
  thumb: { maxBytes: 400 * 1024, maxDimension: 480 },
};

const EXTENSIONS: Record<ImageContentType, string> = { "image/webp": "webp", "image/jpeg": "jpg" };
const UPLOAD_TTL_SECONDS = 5 * 60;

/**
 * Owns image storage in S3. Browsers upload straight to S3 with short-lived presigned POSTs
 * (so image bytes never pass through — or bill — the Lambda), into a per-user `uploads/`
 * staging prefix that S3 lifecycle rules expire after a day. When a recipe is saved the
 * referenced uploads are verified (owner, size, magic bytes) and copied to the permanent
 * `images/` prefix, which CloudFront serves with long-lived immutable caching.
 */
export class ImageService {
  constructor(
    private readonly s3: S3Client = s3Client,
    private readonly presignS3: S3Client = s3PresignClient,
    private readonly bucket: string = env.IMAGE_BUCKET,
    private readonly publicBaseUrl: string = env.IMAGE_PUBLIC_BASE_URL
  ) {}

  async createUploads(
    userId: string,
    purpose: UploadPurpose,
    contentType: ImageContentType
  ): Promise<PresignedUpload[]> {
    const variants: UploadVariant[] = purpose === "recipe" ? ["full", "thumb"] : ["full"];
    const id = randomUUID();
    return Promise.all(
      variants.map(async (variant) => {
        const { maxBytes, maxDimension } = VARIANTS[variant];
        const key = `uploads/${userId}/${id}-${variant}.${EXTENSIONS[contentType]}`;
        const { url, fields } = await createPresignedPost(this.presignS3, {
          Bucket: this.bucket,
          Key: key,
          Conditions: [
            ["content-length-range", 1, maxBytes],
            ["eq", "$Content-Type", contentType],
          ],
          Fields: { "Content-Type": contentType },
          Expires: UPLOAD_TTL_SECONDS,
        });
        return { variant, key, url, fields, maxBytes, maxDimension };
      })
    );
  }

  /**
   * Verifies a staged upload belongs to the user and really is an image of an allowed type,
   * then copies it to permanent storage. Returns the permanent key.
   */
  async commit(userId: string, uploadKey: string, variant: UploadVariant): Promise<string> {
    const prefix = `uploads/${userId}/`;
    const match = /^uploads\/[^/]+\/([0-9a-f-]{36})-(full|thumb)\.(webp|jpg)$/.exec(uploadKey);
    if (!uploadKey.startsWith(prefix) || !match || match[2] !== variant) {
      throw new ValidationError("Invalid image upload reference");
    }

    let head;
    try {
      head = await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: uploadKey }));
    } catch {
      throw new ValidationError("Image upload not found or expired. Please re-upload the photo.");
    }
    if (!head.ContentLength || head.ContentLength > VARIANTS[variant].maxBytes) {
      throw new ValidationError("Image is too large");
    }

    const ext = match[3];
    const magic = await this.readHead(uploadKey, 12);
    if (!matchesMagicBytes(magic, ext === "webp" ? "image/webp" : "image/jpeg")) {
      throw new ValidationError("Uploaded file is not a valid image");
    }

    const finalKey = `images/${userId}/${match[1]}-${variant}.${ext}`;
    await this.s3.send(
      new CopyObjectCommand({
        Bucket: this.bucket,
        CopySource: `${this.bucket}/${uploadKey}`,
        Key: finalKey,
        MetadataDirective: "REPLACE",
        ContentType: ext === "webp" ? "image/webp" : "image/jpeg",
        CacheControl: "public, max-age=31536000, immutable",
      })
    );
    return finalKey;
  }

  /** Deletes permanent images. Silently ignores keys outside the user's own prefix. */
  async deleteKeys(userId: string, keys: string[]): Promise<void> {
    const owned = keys.filter((k) => k.startsWith(`images/${userId}/`));
    for (let i = 0; i < owned.length; i += 1000) {
      await this.s3.send(
        new DeleteObjectsCommand({
          Bucket: this.bucket,
          Delete: { Objects: owned.slice(i, i + 1000).map((key) => ({ Key: key })), Quiet: true },
        })
      );
    }
  }

  async deleteAllForUser(userId: string): Promise<void> {
    for (const prefix of [`images/${userId}/`, `uploads/${userId}/`]) {
      let token: string | undefined;
      do {
        const res = await this.s3.send(
          new ListObjectsV2Command({
            Bucket: this.bucket,
            Prefix: prefix,
            ContinuationToken: token,
          })
        );
        const keys = (res.Contents ?? []).map((o) => o.Key!).filter(Boolean);
        if (keys.length) {
          await this.s3.send(
            new DeleteObjectsCommand({
              Bucket: this.bucket,
              Delete: { Objects: keys.map((key) => ({ Key: key })), Quiet: true },
            })
          );
        }
        token = res.NextContinuationToken;
      } while (token);
    }
  }

  publicUrl(key: string): string {
    return `${this.publicBaseUrl}/${key}`;
  }

  /** Resolves a stored ImageRef into browser-facing URLs. */
  toView(ref: ImageRef | undefined): ImageView | null {
    if (!ref) return null;
    if ("externalUrl" in ref) return { url: ref.externalUrl, thumbUrl: ref.externalUrl, ref };
    return {
      url: this.publicUrl(ref.key),
      thumbUrl: this.publicUrl(ref.thumbKey ?? ref.key),
      ref,
    };
  }

  private async readHead(key: string, bytes: number): Promise<Uint8Array> {
    const res = await this.s3.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: `bytes=0-${bytes - 1}` })
    );
    return (await res.Body?.transformToByteArray()) ?? new Uint8Array();
  }
}

export interface ImageView {
  url: string;
  thumbUrl: string;
  /** Opaque reference the client echoes back to keep an existing image on update. */
  ref: ImageRef;
}

export function matchesMagicBytes(b: Uint8Array, type: ImageContentType): boolean {
  if (type === "image/jpeg")
    return b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  // RIFF....WEBP
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  return b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
}

export const imageService = new ImageService();
