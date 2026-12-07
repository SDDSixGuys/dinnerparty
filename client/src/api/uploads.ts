import { HttpClient, httpClient } from "./http";
import { prepareImage, type PreparedImage } from "../utils/imageProcessing";

export type UploadPurpose = "recipe" | "step";

interface PresignedUpload {
  variant: "full" | "thumb";
  key: string;
  url: string;
  fields: Record<string, string>;
  maxBytes: number;
  maxDimension: number;
}

export class UploadApiClient {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  /**
   * Resizes/compresses a photo in the browser and uploads it straight to S3 using presigned
   * POSTs from the API. Returns the value to put in a recipe's `image` field.
   * Recipe hero images also get a small thumbnail for list views.
   */
  async uploadImage(
    file: File,
    purpose: UploadPurpose
  ): Promise<{ uploadKey: string; thumbUploadKey?: string; previewUrl: string }> {
    const prepared = await prepareImage(file, purpose === "recipe");
    const { uploads } = await this.http.json<{ uploads: PresignedUpload[] }>("/api/uploads", {
      method: "POST",
      body: JSON.stringify({ purpose, contentType: prepared.contentType }),
    });

    const full = uploads.find((u) => u.variant === "full")!;
    const thumb = uploads.find((u) => u.variant === "thumb");
    await Promise.all([
      postToS3(full, prepared.full, prepared),
      thumb && prepared.thumb ? postToS3(thumb, prepared.thumb, prepared) : undefined,
    ]);

    return {
      uploadKey: full.key,
      thumbUploadKey: thumb && prepared.thumb ? thumb.key : undefined,
      previewUrl: URL.createObjectURL(prepared.full),
    };
  }
}

async function postToS3(target: PresignedUpload, blob: Blob, prepared: PreparedImage) {
  if (blob.size > target.maxBytes) throw new Error("Photo is too large even after compression");
  const form = new FormData();
  for (const [k, v] of Object.entries(target.fields)) form.append(k, v);
  form.append("file", blob, `photo.${prepared.contentType === "image/webp" ? "webp" : "jpg"}`);
  const res = await fetch(target.url, { method: "POST", body: form });
  if (!res.ok) throw new Error("Photo upload failed. Please try again.");
}

export const uploadApiClient = new UploadApiClient(httpClient);
