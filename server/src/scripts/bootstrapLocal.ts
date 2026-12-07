/**
 * Creates the DynamoDB table and S3 bucket in the local emulators (DynamoDB Local and
 * SeaweedFS), mirroring what infra/template.yaml provisions in AWS. Idempotent.
 * Refuses to run against real AWS endpoints.
 */
import {
  CreateTableCommand,
  DescribeTableCommand,
  DynamoDBClient,
  UpdateTimeToLiveCommand,
} from "@aws-sdk/client-dynamodb";
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketCorsCommand,
  PutBucketPolicyCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { env } from "../config/env";

async function main() {
  if (!env.DYNAMODB_ENDPOINT || !env.S3_ENDPOINT) {
    throw new Error(
      "bootstrapLocal only runs against local emulators (set DYNAMODB_ENDPOINT and S3_ENDPOINT)"
    );
  }

  const dynamo = new DynamoDBClient({ region: env.AWS_REGION, endpoint: env.DYNAMODB_ENDPOINT });
  try {
    await dynamo.send(new DescribeTableCommand({ TableName: env.TABLE_NAME }));
    console.log(`Table ${env.TABLE_NAME} already exists`);
  } catch {
    await dynamo.send(
      new CreateTableCommand({
        TableName: env.TABLE_NAME,
        BillingMode: "PAY_PER_REQUEST",
        AttributeDefinitions: [
          { AttributeName: "PK", AttributeType: "S" },
          { AttributeName: "SK", AttributeType: "S" },
        ],
        KeySchema: [
          { AttributeName: "PK", KeyType: "HASH" },
          { AttributeName: "SK", KeyType: "RANGE" },
        ],
      })
    );
    await dynamo.send(
      new UpdateTimeToLiveCommand({
        TableName: env.TABLE_NAME,
        TimeToLiveSpecification: { AttributeName: "expiresAt", Enabled: true },
      })
    );
    console.log(`Created table ${env.TABLE_NAME}`);
  }

  const s3 = new S3Client({
    region: env.AWS_REGION,
    endpoint: env.S3_ENDPOINT,
    forcePathStyle: true,
  });
  try {
    await s3.send(new HeadBucketCommand({ Bucket: env.IMAGE_BUCKET }));
    console.log(`Bucket ${env.IMAGE_BUCKET} already exists`);
  } catch {
    await s3.send(new CreateBucketCommand({ Bucket: env.IMAGE_BUCKET }));
    console.log(`Created bucket ${env.IMAGE_BUCKET}`);
  }

  // Emulator support for these varies; AWS gets the equivalent config from the template.
  await bestEffort("bucket CORS", () =>
    s3.send(
      new PutBucketCorsCommand({
        Bucket: env.IMAGE_BUCKET,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedOrigins: [env.CLIENT_URL],
              AllowedMethods: ["POST"],
              AllowedHeaders: ["*"],
              MaxAgeSeconds: 3600,
            },
          ],
        },
      })
    )
  );
  await bestEffort("public-read policy for images/", () =>
    s3.send(
      new PutBucketPolicyCommand({
        Bucket: env.IMAGE_BUCKET,
        Policy: JSON.stringify({
          Version: "2012-10-17",
          Statement: [
            {
              Effect: "Allow",
              Principal: "*",
              Action: ["s3:GetObject"],
              Resource: [`arn:aws:s3:::${env.IMAGE_BUCKET}/images/*`],
            },
          ],
        }),
      })
    )
  );
}

async function bestEffort(label: string, fn: () => Promise<unknown>) {
  try {
    await fn();
    console.log(`Applied ${label}`);
  } catch (err) {
    console.warn(`Skipped ${label} (emulator does not support it): ${(err as Error).name}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
