import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { DynamoTable, defaultTable, keys } from "./DynamoTable";
import type { Folder, Identity, User, UserPreferences } from "../models";

export class UserRepository {
  constructor(private readonly table: DynamoTable = defaultTable) {}

  findById(userId: string): Promise<User | null> {
    return this.table.get<User>(keys.user(userId));
  }

  async findIdByIdentity(provider: string, subject: string): Promise<string | null> {
    const identity = await this.table.get<Identity>(keys.identity(provider, subject), true);
    return identity?.userId ?? null;
  }

  async findIdByEmail(email: string): Promise<string | null> {
    const guard = await this.table.get<{ userId: string }>(keys.email(email), true);
    return guard?.userId ?? null;
  }

  /**
   * Atomically creates the user, their root folder, the identity link and the email
   * uniqueness guard. Fails (ConditionalCheckFailed) if any of them already exist, which
   * makes concurrent first-logins for the same account safe.
   */
  async createWithIdentity(user: User, rootFolder: Folder, identity: Identity): Promise<void> {
    const notExists = "attribute_not_exists(PK)";
    const t = this.table;
    await t.transactWrite([
      t.transactPut(keys.user(user.id), user, notExists),
      t.transactPut(keys.folder(user.id, rootFolder.id), rootFolder, notExists),
      t.transactPut(keys.identity(identity.provider, identity.subject), identity, notExists),
      t.transactPut(keys.email(user.email), { userId: user.id }, notExists),
    ]);
  }

  /** Links an additional identity to an existing user (e.g. a second sign-in provider). */
  async linkIdentity(identity: Identity): Promise<void> {
    const ref = { provider: identity.provider, subject: identity.subject };
    await this.table.transactWrite([
      this.table.transactPut(
        keys.identity(identity.provider, identity.subject),
        identity,
        "attribute_not_exists(PK)"
      ),
      {
        Update: {
          TableName: this.table.tableName,
          Key: keys.user(identity.userId),
          UpdateExpression:
            "SET identities = list_append(if_not_exists(identities, :empty), :ref), updatedAt = :now",
          ConditionExpression: "attribute_exists(PK)",
          ExpressionAttributeValues: { ":ref": [ref], ":empty": [], ":now": identity.createdAt },
        },
      },
    ]);
  }

  async updateProfile(
    userId: string,
    fields: Partial<Pick<User, "displayName" | "avatarUrl" | "emailVerified">>
  ): Promise<User | null> {
    return this.update(userId, { ...fields });
  }

  async updatePreferences(userId: string, preferences: UserPreferences): Promise<User | null> {
    return this.update(userId, { preferences });
  }

  async incrementSessionVersion(userId: string): Promise<void> {
    await this.table.client.send(
      new UpdateCommand({
        TableName: this.table.tableName,
        Key: keys.user(userId),
        UpdateExpression: "ADD sessionVersion :one SET updatedAt = :now",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeValues: { ":one": 1, ":now": new Date().toISOString() },
      })
    );
  }

  /** Removes every item in the user's partition plus their identity/email index items. */
  async deleteAll(user: User): Promise<void> {
    const owned = await this.table.queryKeys(`USER#${user.id}`);
    const identityKeys = (user.identities ?? []).map((i) => keys.identity(i.provider, i.subject));
    // Delete the profile last so a partially-failed deletion can be retried by the user.
    const profileKey = keys.user(user.id);
    const others = owned.filter((k) => k.SK !== profileKey.SK);
    await this.table.batchWrite([], [...others, ...identityKeys, keys.email(user.email)]);
    await this.table.delete(profileKey);
  }

  private async update(userId: string, fields: Record<string, unknown>): Promise<User | null> {
    const entries = Object.entries({ ...fields, updatedAt: new Date().toISOString() }).filter(
      ([, v]) => v !== undefined
    );
    const names: Record<string, string> = {};
    const values: Record<string, unknown> = {};
    const sets = entries.map(([k, v], i) => {
      names[`#f${i}`] = k;
      values[`:v${i}`] = v;
      return `#f${i} = :v${i}`;
    });

    try {
      const res = await this.table.client.send(
        new UpdateCommand({
          TableName: this.table.tableName,
          Key: keys.user(userId),
          UpdateExpression: `SET ${sets.join(", ")}`,
          ConditionExpression: "attribute_exists(PK)",
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: values,
          ReturnValues: "ALL_NEW",
        })
      );
      if (!res.Attributes) return null;
      const { PK, SK, ...user } = res.Attributes;
      return user as User;
    } catch (err) {
      if ((err as { name?: string }).name === "ConditionalCheckFailedException") return null;
      throw err;
    }
  }
}
