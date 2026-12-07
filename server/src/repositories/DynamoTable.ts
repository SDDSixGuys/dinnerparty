import {
  BatchWriteCommand,
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  type QueryCommandInput,
  TransactWriteCommand,
  type TransactWriteCommandInput,
} from "@aws-sdk/lib-dynamodb";
import { documentClient } from "../config/aws";
import { env } from "../config/env";

/**
 * Single-table key layout. Every entity a user owns lives under that user's partition so
 * every request is a cheap, tenant-isolated Query/Get — no Scans and no GSIs (GSIs would
 * eat into the always-free provisioned capacity).
 *
 *   PK                          SK                 entity
 *   USER#<userId>               PROFILE            User
 *   USER#<userId>               RECIPE#<id>        Recipe
 *   USER#<userId>               FOLDER#<id>        Folder
 *   IDENTITY#<provider>#<sub>   IDENTITY           Identity -> userId
 *   EMAIL#<email>               EMAIL              uniqueness guard for user email
 *   QUOTA#<scope>               <yyyy-mm-dd>       daily usage counter (TTL'd)
 */
export const keys = {
  user: (userId: string) => ({ PK: `USER#${userId}`, SK: "PROFILE" }),
  recipe: (userId: string, id: string) => ({ PK: `USER#${userId}`, SK: `RECIPE#${id}` }),
  folder: (userId: string, id: string) => ({ PK: `USER#${userId}`, SK: `FOLDER#${id}` }),
  identity: (provider: string, subject: string) => ({
    PK: `IDENTITY#${provider}#${subject}`,
    SK: "IDENTITY",
  }),
  email: (email: string) => ({ PK: `EMAIL#${email.toLowerCase()}`, SK: "EMAIL" }),
  quota: (scope: string, day: string) => ({ PK: `QUOTA#${scope}`, SK: day }),
};

export type ItemKey = { PK: string; SK: string };

/** Thin wrapper over the DocumentClient that owns the table name and key hygiene. */
export class DynamoTable {
  constructor(
    readonly client: DynamoDBDocumentClient = documentClient,
    readonly tableName: string = env.TABLE_NAME
  ) {}

  async get<T>(key: ItemKey, consistent = false): Promise<T | null> {
    const res = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: key, ConsistentRead: consistent })
    );
    return res.Item ? stripKeys<T>(res.Item) : null;
  }

  async put(
    key: ItemKey,
    data: object,
    opts: {
      condition?: string;
      names?: Record<string, string>;
      values?: Record<string, unknown>;
    } = {}
  ): Promise<void> {
    await this.client.send(
      new PutCommand({
        TableName: this.tableName,
        Item: { ...data, ...key },
        ConditionExpression: opts.condition,
        ExpressionAttributeNames: opts.names,
        ExpressionAttributeValues: opts.values,
      })
    );
  }

  async delete(key: ItemKey, condition?: string): Promise<void> {
    await this.client.send(
      new DeleteCommand({ TableName: this.tableName, Key: key, ConditionExpression: condition })
    );
  }

  /** Queries every page of a partition (optionally narrowed by SK prefix). */
  async queryAll<T>(pk: string, skPrefix?: string): Promise<T[]> {
    const items: T[] = [];
    let startKey: QueryCommandInput["ExclusiveStartKey"];
    do {
      const res = await this.client.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: skPrefix ? "PK = :pk AND begins_with(SK, :sk)" : "PK = :pk",
          ExpressionAttributeValues: skPrefix ? { ":pk": pk, ":sk": skPrefix } : { ":pk": pk },
          ExclusiveStartKey: startKey,
        })
      );
      for (const item of res.Items ?? []) items.push(stripKeys<T>(item));
      startKey = res.LastEvaluatedKey;
    } while (startKey);
    return items;
  }

  /** Lists only the primary keys of a partition (cheap: no attribute payload is projected). */
  async queryKeys(pk: string): Promise<ItemKey[]> {
    const out: ItemKey[] = [];
    let startKey: QueryCommandInput["ExclusiveStartKey"];
    do {
      const res = await this.client.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: "PK = :pk",
          ExpressionAttributeValues: { ":pk": pk },
          ProjectionExpression: "PK, SK",
          ExclusiveStartKey: startKey,
        })
      );
      for (const i of res.Items ?? []) out.push({ PK: i.PK as string, SK: i.SK as string });
      startKey = res.LastEvaluatedKey;
    } while (startKey);
    return out;
  }

  /** Builds a conditional Put entry for transactWrite. */
  transactPut(key: ItemKey, item: object, condition?: string) {
    return {
      Put: {
        TableName: this.tableName,
        Item: { ...item, ...key },
        ...(condition && { ConditionExpression: condition }),
      },
    };
  }

  async transactWrite(items: NonNullable<TransactWriteCommandInput["TransactItems"]>) {
    await this.client.send(new TransactWriteCommand({ TransactItems: items }));
  }

  /** Batch writes in chunks of 25 (DynamoDB limit), retrying unprocessed items with backoff. */
  async batchWrite(puts: Array<{ key: ItemKey; data: object }>, deletes: ItemKey[] = []) {
    const requests = [
      ...puts.map((p) => ({ PutRequest: { Item: { ...p.data, ...p.key } } })),
      ...deletes.map((k) => ({ DeleteRequest: { Key: k } })),
    ];

    for (let i = 0; i < requests.length; i += 25) {
      let pending = requests.slice(i, i + 25);
      for (let attempt = 0; pending.length > 0; attempt++) {
        if (attempt > 0) await sleep(Math.min(50 * 2 ** attempt, 2000));
        if (attempt > 8) throw new Error("DynamoDB batch write did not complete");
        const res = await this.client.send(
          new BatchWriteCommand({ RequestItems: { [this.tableName]: pending } })
        );
        pending = (res.UnprocessedItems?.[this.tableName] ?? []) as typeof pending;
      }
    }
  }
}

function stripKeys<T>(item: Record<string, unknown>): T {
  const { PK, SK, expiresAt, ...rest } = item;
  return rest as T;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export function isConditionalCheckFailed(err: unknown): boolean {
  const name = (err as { name?: string })?.name;
  return name === "ConditionalCheckFailedException" || name === "TransactionCanceledException";
}

export const defaultTable = new DynamoTable();
