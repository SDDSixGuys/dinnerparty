import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { S3Client } from "@aws-sdk/client-s3";
import { env } from "./env";

/**
 * Shared AWS SDK clients. Created once per process so Lambda warm invocations reuse
 * connections. Endpoint overrides point at DynamoDB Local / MinIO during local development;
 * in AWS they are unset and credentials come from the Lambda execution role.
 */
const dynamo = new DynamoDBClient({
  region: env.AWS_REGION,
  ...(env.DYNAMODB_ENDPOINT && { endpoint: env.DYNAMODB_ENDPOINT }),
});

export const documentClient = DynamoDBDocumentClient.from(dynamo, {
  marshallOptions: { removeUndefinedValues: true, convertClassInstanceToMap: false },
});

export const s3Client = new S3Client({
  region: env.AWS_REGION,
  ...(env.S3_ENDPOINT && { endpoint: env.S3_ENDPOINT, forcePathStyle: true }),
});

// Client used only to sign browser-facing upload URLs, so the signed host is reachable
// from the browser (differs from S3_ENDPOINT when running inside docker-compose).
export const s3PresignClient = new S3Client({
  region: env.AWS_REGION,
  ...((env.S3_PUBLIC_ENDPOINT || env.S3_ENDPOINT) && {
    endpoint: env.S3_PUBLIC_ENDPOINT || env.S3_ENDPOINT,
    forcePathStyle: true,
  }),
});
