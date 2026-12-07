import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // Integration tests run against DynamoDB Local + SeaweedFS (npm run local:up) and are
    // skipped automatically when those aren't reachable.
    env: {
      NODE_ENV: "test",
      AWS_REGION: "us-east-1",
      AWS_ACCESS_KEY_ID: "local",
      AWS_SECRET_ACCESS_KEY: "local",
      DYNAMODB_ENDPOINT: "http://localhost:8000",
      S3_ENDPOINT: "http://localhost:8333",
      TABLE_NAME: `dinnerparty-test-${process.pid}`,
      IMAGE_BUCKET: "dinnerparty-images",
      SESSION_SECRET: "test-session-secret-that-is-at-least-32-chars", // check-secrets: allow
      ENABLE_DEV_LOGIN: "true",
      AI_PROVIDER: "mock",
      CLIENT_URL: "http://localhost:5173",
    },
    testTimeout: 15_000,
  },
});
