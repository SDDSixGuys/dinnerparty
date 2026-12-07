import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { DynamoTable, defaultTable, isConditionalCheckFailed, keys } from "./DynamoTable";

/**
 * Durable daily usage counters (e.g. AI imports). Unlike the in-memory token buckets these
 * are shared across every Lambda instance, so they put a hard ceiling on spend that scales
 * with neither traffic nor concurrency. Items expire automatically via DynamoDB TTL.
 */
export class QuotaRepository {
  constructor(private readonly table: DynamoTable = defaultTable) {}

  /**
   * Atomically increments the counter for `scope` today, unless it is already at `limit`.
   * Returns false (and does not increment) when the quota is exhausted.
   */
  async tryConsume(scope: string, limit: number, now = new Date()): Promise<boolean> {
    if (limit <= 0) return false;
    const day = now.toISOString().slice(0, 10);
    const expiresAt = Math.floor(now.getTime() / 1000) + 3 * 24 * 60 * 60;
    try {
      await this.table.client.send(
        new UpdateCommand({
          TableName: this.table.tableName,
          Key: keys.quota(scope, day),
          UpdateExpression: "ADD used :one SET expiresAt = :exp",
          ConditionExpression: "attribute_not_exists(used) OR used < :limit",
          ExpressionAttributeValues: { ":one": 1, ":limit": limit, ":exp": expiresAt },
        })
      );
      return true;
    } catch (err) {
      if (isConditionalCheckFailed(err)) return false;
      throw err;
    }
  }

  /** Gives back a unit consumed by tryConsume (e.g. when the guarded operation failed early). */
  async refund(scope: string, now = new Date()): Promise<void> {
    const day = now.toISOString().slice(0, 10);
    try {
      await this.table.client.send(
        new UpdateCommand({
          TableName: this.table.tableName,
          Key: keys.quota(scope, day),
          UpdateExpression: "ADD used :neg",
          ConditionExpression: "used > :zero",
          ExpressionAttributeValues: { ":neg": -1, ":zero": 0 },
        })
      );
    } catch (err) {
      if (!isConditionalCheckFailed(err)) throw err;
    }
  }
}
