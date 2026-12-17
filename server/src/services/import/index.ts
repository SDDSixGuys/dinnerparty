import { BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";
import { env } from "../../config/env";
import type { QuotaRepository } from "../../repositories/QuotaRepository";
import { BedrockRecipeExtractor } from "./BedrockRecipeExtractor";
import { JsonLdRecipeExtractor } from "./JsonLdRecipeExtractor";
import { MockRecipeExtractor } from "./MockRecipeExtractor";
import type { RecipeImporter } from "./RecipeImporter";
import { RecipeNormalizer } from "./RecipeNormalizer";
import { SafeFetcher } from "./SafeFetcher";
import type { RecipeExtractor } from "./types";
import { UrlRecipeImporter } from "./UrlRecipeImporter";

export type { ImportedRecipe, RecipeImporter } from "./RecipeImporter";

function createFallbackExtractor(): RecipeExtractor | null {
  switch (env.AI_PROVIDER) {
    case "bedrock":
      return new BedrockRecipeExtractor(
        new BedrockRuntimeClient({ region: env.AWS_REGION, maxAttempts: 2 }),
        {
          modelId: env.BEDROCK_MODEL_ID,
        }
      );
    case "mock":
      return new MockRecipeExtractor();
    case "disabled":
      return null;
  }
}

/** Composition root for URL import: wires the fetcher, extractors and quotas together. */
export function createRecipeImporter(quotas: QuotaRepository): RecipeImporter {
  return new UrlRecipeImporter({
    fetcher: new SafeFetcher({
      userAgent: `Mozilla/5.0 (compatible; DinnerPartyRecipeImporter/1.0; +${env.CLIENT_URL})`,
    }),
    structured: new JsonLdRecipeExtractor(),
    fallback: createFallbackExtractor(),
    normalizer: new RecipeNormalizer(),
    quotas,
    limits: {
      perUserDaily: env.IMPORT_DAILY_LIMIT_PER_USER,
      aiGlobalDaily: env.AI_DAILY_LIMIT_GLOBAL,
      aiPerUserHourly: env.AI_HOURLY_LIMIT_PER_USER,
    },
  });
}
