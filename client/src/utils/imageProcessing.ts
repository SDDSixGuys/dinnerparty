export type ImageContentType = "image/webp" | "image/jpeg";

export interface PreparedImage {
  full: Blob;
  thumb?: Blob;
  contentType: ImageContentType;
  width: number;
  height: number;
}

/** Longest-edge targets. 1600px stays sharp on retina tablets; thumbs serve list cards. */
const FULL_MAX = 1600;
const THUMB_MAX = 480;
const FULL_QUALITY = 0.82;
const THUMB_QUALITY = 0.75;
const MAX_INPUT_BYTES = 40 * 1024 * 1024;

/**
 * Decodes a user photo (honouring EXIF orientation), downsizes it and re-encodes it as WebP
 * (JPEG where the browser can't encode WebP, e.g. older Safari). Re-encoding also strips
 * EXIF metadata such as GPS location. Typical phone photos shrink from 3–8 MB to ~200–400 KB
 * with no visible loss at display size.
 */
export async function prepareImage(file: File, withThumb: boolean): Promise<PreparedImage> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file");
  if (file.size > MAX_INPUT_BYTES) throw new Error("That photo is too large (max 40 MB)");

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("This photo format isn't supported by your browser. Try a JPEG or PNG.");
  }

  try {
    const contentType = await preferredType();
    const full = await encode(bitmap, FULL_MAX, contentType, FULL_QUALITY);
    const thumb = withThumb
      ? await encode(bitmap, THUMB_MAX, contentType, THUMB_QUALITY)
      : undefined;
    const { width, height } = fit(bitmap.width, bitmap.height, FULL_MAX);
    return { full, thumb, contentType, width, height };
  } finally {
    bitmap.close();
  }
}

function fit(w: number, h: number, max: number) {
  const scale = Math.min(1, max / Math.max(w, h));
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

async function encode(
  bitmap: ImageBitmap,
  max: number,
  type: ImageContentType,
  quality: number
): Promise<Blob> {
  const { width, height } = fit(bitmap.width, bitmap.height, max);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not process image");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  if (type === "image/jpeg") {
    // JPEG has no alpha; flatten transparent PNGs onto white instead of black.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(bitmap, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  canvas.width = canvas.height = 0; // release memory promptly on iOS
  if (!blob || blob.type !== type) throw new Error("Could not process image");
  return blob;
}

let webpSupport: Promise<boolean> | undefined;

/** Feature-detects WebP *encoding* (decoding support doesn't imply it). */
function preferredType(): Promise<ImageContentType> {
  webpSupport ??= new Promise<boolean>((resolve) => {
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    c.toBlob((b) => resolve(b?.type === "image/webp"), "image/webp", 0.8);
  });
  return webpSupport.then((ok) => (ok ? "image/webp" : "image/jpeg"));
}
