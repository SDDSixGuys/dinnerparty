/*
 * Everything that touches PDF.js lives here and is loaded with a dynamic import(), so the
 * library (and its ~1.3 MB worker) is only downloaded when someone actually picks a PDF.
 *
 * The PDF never leaves the device as a file: text PDFs become plain text, and scanned PDFs
 * become a few downscaled JPEG page images, both held in memory only.
 *
 * The legacy build is used because the modern one relies on very recent JS built-ins (e.g.
 * Map.prototype.getOrInsert) that older iOS/Android browsers don't have yet.
 */
import {
  GlobalWorkerOptions,
  getDocument,
  PasswordException,
  type PDFDocumentProxy,
  version,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { joinPdfPages, pageTextLines } from "./textLines";

GlobalWorkerOptions.workerSrc = workerUrl;

/** Where vite.config.ts puts PDF.js's image decoders (versioned, so cached immutably). */
const PDFJS_DECODERS_URL = new URL(
  `${import.meta.env.BASE_URL}assets/pdfjs-${version}/`,
  window.location.origin
).href;

/** Largest file we'll open in the browser (memory on phones, not upload size). */
export const MAX_PDF_FILE_BYTES = 25 * 1024 * 1024;
/** Recipes are short; text beyond this many pages is ignored. */
const MAX_TEXT_PAGES = 30;

/** Must match the server's caps in recipe.schema.ts (MAX_SCAN_*). */
export const MAX_SCAN_PAGES = 4;
const MAX_SCAN_PAGE_BYTES = 1_000_000;
const MAX_SCAN_TOTAL_BYTES = 3_000_000;
/** Long edge in px. Claude downscales anything larger, so bigger only costs bandwidth. */
const SCAN_LONG_EDGE = 1568;

export class PdfReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfReadError";
  }
}

export interface OpenedPdf {
  pageCount: number;
  /** Reconstructed text, capped to what the import endpoint accepts. */
  text: string;
  /** Renders the first pages to JPEG (base64, no data: prefix) for the scanned-PDF path. */
  renderPages(): Promise<string[]>;
  close(): Promise<void>;
}

export async function openPdf(file: File): Promise<OpenedPdf> {
  if (file.size > MAX_PDF_FILE_BYTES) {
    throw new PdfReadError("That PDF is too large. Try one under 25 MB.");
  }
  const data = new Uint8Array(await file.arrayBuffer());
  if (!isPdf(data)) throw new PdfReadError("That file isn't a PDF.");

  const task = getDocument({
    data,
    enableXfa: false,
    // Scanned pages are often JBIG2/JPEG 2000. The pure-JS decoders avoid needing
    // 'wasm-unsafe-eval' in the CSP; they're emitted next to the worker by vite.config.ts.
    useWasm: false,
    wasmUrl: PDFJS_DECODERS_URL,
    // Image-heavy pages are rendered at modest sizes anyway; refuse absurd embedded images.
    maxImageSize: 64 * 1024 * 1024,
  });
  let doc: PDFDocumentProxy;
  try {
    doc = await task.promise;
  } catch (err) {
    void task.destroy();
    if (err instanceof PasswordException) {
      throw new PdfReadError("That PDF is password protected. Remove the password and try again.");
    }
    throw new PdfReadError("We couldn't open that PDF. It may be damaged.");
  }

  const pages: string[][] = [];
  try {
    for (let n = 1; n <= Math.min(doc.numPages, MAX_TEXT_PAGES); n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      pages.push(pageTextLines(content.items.filter((item) => "str" in item)));
      page.cleanup();
    }
  } catch {
    // A page with a broken text layer shouldn't block the image fallback.
  }

  return {
    pageCount: doc.numPages,
    text: joinPdfPages(pages),
    renderPages: () => renderPages(doc),
    // Tears down the worker and drops the document from memory.
    close: () => task.destroy(),
  };
}

function isPdf(b: Uint8Array): boolean {
  // "%PDF-" may be preceded by a little junk; PDF readers search the first 1 KB.
  const head = new TextDecoder("latin1").decode(b.subarray(0, 1024));
  return head.includes("%PDF-");
}

async function renderPages(doc: PDFDocumentProxy): Promise<string[]> {
  const out: string[] = [];
  let total = 0;
  for (let n = 1; n <= Math.min(doc.numPages, MAX_SCAN_PAGES); n++) {
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    let scale = SCAN_LONG_EDGE / Math.max(base.width, base.height);
    let blob: Blob | null = null;
    // Shrink until the page fits the per-page cap (dense photos can be large).
    for (let attempt = 0; attempt < 4; attempt++) {
      blob = await renderToJpeg(page, scale, attempt === 0 ? 0.82 : 0.7);
      if (blob.size <= MAX_SCAN_PAGE_BYTES) break;
      scale *= 0.75;
      blob = null;
    }
    page.cleanup();
    if (!blob || total + blob.size > MAX_SCAN_TOTAL_BYTES) break;
    total += blob.size;
    out.push(await toBase64(blob));
  }
  if (out.length === 0) throw new PdfReadError("We couldn't read the pages of that PDF.");
  return out;
}

async function renderToJpeg(
  page: Awaited<ReturnType<PDFDocumentProxy["getPage"]>>,
  scale: number,
  quality: number
): Promise<Blob> {
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  try {
    await page.render({ canvas, viewport, background: "#ffffff" }).promise;
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality)
    );
    if (!blob) throw new PdfReadError("We couldn't read the pages of that PDF.");
    return blob;
  } finally {
    // Free the bitmap promptly; phones have tight canvas memory limits.
    canvas.width = 0;
    canvas.height = 0;
  }
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
