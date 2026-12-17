import { ServiceUnavailableError } from "../../errors/AppError";

/** An HTML page that has been fetched safely. `url` is the final URL after redirects. */
export interface FetchedPage {
  url: string;
  html: string;
}

/** Downloads a user-supplied URL. Implementations must refuse internal/private targets. */
export interface PageFetcher {
  fetch(url: string): Promise<FetchedPage>;
}

/**
 * Loosely-typed recipe as produced by an extractor. Nothing here is trusted: every value is
 * re-validated, clamped and cleaned by RecipeNormalizer before it reaches the service layer.
 */
export interface RawRecipe {
  title?: unknown;
  description?: unknown;
  imageUrl?: unknown;
  ingredients?: unknown;
  instructions?: unknown;
  prepTimeMinutes?: unknown;
  cookTimeMinutes?: unknown;
  totalTimeMinutes?: unknown;
  servings?: unknown;
  cuisine?: unknown;
  course?: unknown;
  difficulty?: unknown;
  notes?: unknown;
}

/**
 * One page of a scanned document, rendered to JPEG by the client. Held in memory only for the
 * duration of the request: never written to disk, S3, the database or the logs.
 */
export interface PageImage {
  format: "jpeg";
  bytes: Uint8Array;
}

/** Strategy for pulling a recipe out of a page. Returns null when the page has none. */
export interface RecipeExtractor {
  readonly name: string;
  extract(page: FetchedPage): Promise<RawRecipe | null>;
  /** Reads a recipe from page images (scanned PDFs). Only extractors that can see implement it. */
  extractFromImages?(pages: PageImage[]): Promise<RawRecipe | null>;
}

/** The subset of QuotaRepository the importer needs (lets tests use an in-memory fake). */
export interface QuotaStore {
  tryConsume(scope: string, limit: number): Promise<boolean>;
  refund(scope: string): Promise<void>;
}

/**
 * The paid extractor failed. `billed` is false only when the provider provably rejected the
 * call before running the model, which is the one case where quota may be refunded.
 */
export class AiUnavailableError extends ServiceUnavailableError {
  constructor(
    message: string,
    public readonly billed: boolean
  ) {
    super(message);
  }
}
