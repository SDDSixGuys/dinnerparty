import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const booleanString = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(8080),

  // Public origin of the site (CloudFront domain in prod, Vite dev server locally).
  // Used for CORS, CSRF origin checks and S3 upload CORS.
  CLIENT_URL: z.url().default("http://localhost:5173"),

  AWS_REGION: z.string().default("us-east-1"),
  // Overrides for local emulators (DynamoDB Local, MinIO). Leave unset in AWS.
  DYNAMODB_ENDPOINT: z.url().optional(),
  S3_ENDPOINT: z.url().optional(),
  // Public URL the browser uses to reach S3 for presigned uploads when it differs from
  // S3_ENDPOINT (e.g. container talks to http://minio:9000, browser to http://localhost:9000).
  S3_PUBLIC_ENDPOINT: z.url().optional(),

  TABLE_NAME: z.string().min(1).default("dinnerparty"),
  IMAGE_BUCKET: z.string().min(1).default("dinnerparty-images"),
  // Prefix prepended to stored image keys when returned to the browser.
  // Empty in prod (CloudFront serves /images/* from the bucket on the same origin).
  IMAGE_PUBLIC_BASE_URL: z.string().default(""),

  // Session signing secret. In prod this is loaded from SSM (see SecretsProvider) rather
  // than being placed in the Lambda environment.
  SESSION_SECRET: z.string().optional(),
  SESSION_SECRET_SSM_PARAM: z.string().optional(),

  GOOGLE_CLIENT_ID: z.string().optional(),

  // Local-only passwordless login so the app can be exercised without Google.
  // Refused at startup when NODE_ENV=production.
  ENABLE_DEV_LOGIN: booleanString,

  // Recipe import (LLM fallback)
  AI_PROVIDER: z.enum(["bedrock", "mock", "disabled"]).default("bedrock"),
  BEDROCK_MODEL_ID: z.string().default("us.anthropic.claude-haiku-4-5-20251001-v1:0"),
  IMPORT_DAILY_LIMIT_PER_USER: z.coerce.number().int().nonnegative().default(15),
  AI_DAILY_LIMIT_GLOBAL: z.coerce.number().int().nonnegative().default(40),
  AI_HOURLY_LIMIT_PER_USER: z.coerce.number().int().nonnegative().default(5),
  // Presigned photo uploads across all users per day. Sign-up is free, so per-user caps alone
  // don't bound S3 growth; this does (each upload is at most ~2.4 MB full + thumbnail).
  UPLOAD_DAILY_LIMIT_GLOBAL: z.coerce.number().int().nonnegative().default(300),
  // Account abuse caps (see AuthService): new accounts per day site-wide, and successful
  // sign-ins per account per day.
  SIGNUP_DAILY_LIMIT_GLOBAL: z.coerce.number().int().nonnegative().default(20),
  SIGNIN_DAILY_LIMIT_PER_USER: z.coerce.number().int().nonnegative().default(30),

  // Set by the Lambda runtime; used to adjust logging/trust-proxy behaviour.
  AWS_LAMBDA_FUNCTION_NAME: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  throw new Error(`Invalid environment configuration: ${issues}`);
}

export const env = parsed.data;
export type Env = typeof env;

export const isProduction = env.NODE_ENV === "production";
export const isLambda = Boolean(env.AWS_LAMBDA_FUNCTION_NAME);

if (isProduction && env.ENABLE_DEV_LOGIN) {
  throw new Error("ENABLE_DEV_LOGIN must never be enabled in production");
}
if (isProduction && !process.env.CLIENT_URL) {
  throw new Error("CLIENT_URL (the public site origin) is required in production");
}
if (isProduction && !env.GOOGLE_CLIENT_ID) {
  throw new Error("GOOGLE_CLIENT_ID is required in production");
}
if (env.NODE_ENV === "development" && !isLambda && !env.DYNAMODB_ENDPOINT) {
  console.warn(
    "[config] DYNAMODB_ENDPOINT is not set: this development server will use REAL AWS " +
      "DynamoDB/S3 with your default credentials. Copy server/.env.example for local emulators."
  );
}
if (isProduction && !env.SESSION_SECRET && !env.SESSION_SECRET_SSM_PARAM) {
  throw new Error("SESSION_SECRET or SESSION_SECRET_SSM_PARAM is required in production");
}
