import { CreateTableCommand, DeleteTableCommand, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const endpoint = process.env.DYNAMODB_ENDPOINT!;
const table = process.env.TABLE_NAME!;

async function emulatorsUp(): Promise<boolean> {
  try {
    await fetch(endpoint, { signal: AbortSignal.timeout(1000) });
    return true;
  } catch {
    return false;
  }
}

const up = await emulatorsUp();

describe.skipIf(!up)("API (DynamoDB Local)", () => {
  const ddb = new DynamoDBClient({ endpoint, region: "us-east-1" });
  let app: import("express").Express;
  const ORIGIN = "http://localhost:5173";

  beforeAll(async () => {
    await ddb.send(
      new CreateTableCommand({
        TableName: table,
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
    app = (await import("../../src/app")).createApp();
  });

  afterAll(async () => {
    await ddb.send(new DeleteTableCommand({ TableName: table }));
  });

  async function signIn(email: string) {
    const agent = request.agent(app);
    const res = await agent
      .post("/api/auth/sign-in")
      .set("Origin", ORIGIN)
      .send({ provider: "dev", credential: email });
    expect(res.status).toBe(200);
    return { agent, user: res.body.user };
  }

  it("rejects unauthenticated access", async () => {
    expect((await request(app).get("/api/recipes")).status).toBe(401);
  });

  it("creates the account and root folder on first sign-in, reuses it after", async () => {
    const first = await signIn("alice@example.com");
    const second = await signIn("alice@example.com");
    expect(second.user.id).toBe(first.user.id);
    const folders = await first.agent.get("/api/folders");
    expect(folders.body.folders.map((f: { id: string }) => f.id)).toEqual([
      first.user.rootFolderId,
    ]);
  });

  it("blocks cross-site writes", async () => {
    const { agent } = await signIn("csrf@example.com");
    const res = await agent
      .post("/api/recipes")
      .set("Origin", "https://evil.example")
      .send({ title: "x" });
    expect(res.status).toBe(403);
  });

  it("persists preferences on the account", async () => {
    const { agent } = await signIn("prefs@example.com");
    await agent
      .patch("/api/me/preferences")
      .set("Origin", ORIGIN)
      .send({ theme: "nord", fontSize: "large", alarmSound: "bell", alarmVolume: 35 })
      .expect(200);
    const me = await agent.get("/api/me").expect(200);
    expect(me.body.user.preferences).toMatchObject({
      theme: "nord",
      fontSize: "large",
      alarmSound: "bell",
      alarmVolume: 35,
    });
    await agent
      .patch("/api/me/preferences")
      .set("Origin", ORIGIN)
      .send({ alarmSound: "airhorn" })
      .expect(400);
  });

  it("supports recipe CRUD, search, and tenant isolation", async () => {
    const alice = await signIn("crud-alice@example.com");
    const bob = await signIn("crud-bob@example.com");

    const created = await alice.agent
      .post("/api/recipes")
      .set("Origin", ORIGIN)
      .send({
        title: "Tomato Soup",
        ingredients: [{ name: "tomato", quantity: 4 }],
        instructions: [{ stepNumber: 1, text: "Simmer" }],
        folderIds: [alice.user.rootFolderId],
      })
      .expect(201);
    const id = created.body.recipe.id;

    const list = await alice.agent.get("/api/recipes?q=tmt").expect(200);
    expect(list.body.recipes.map((r: { id: string }) => r.id)).toContain(id);

    await bob.agent.get(`/api/recipes/${id}`).expect(404);
    await bob.agent
      .patch(`/api/recipes/${id}`)
      .set("Origin", ORIGIN)
      .send({ title: "pwn" })
      .expect(404);

    const updated = await alice.agent
      .patch(`/api/recipes/${id}`)
      .set("Origin", ORIGIN)
      .send({ isFavorite: true })
      .expect(200);
    expect(updated.body.recipe.isFavorite).toBe(true);
    expect(updated.body.recipe.userId).toBeUndefined();

    await alice.agent
      .patch(`/api/recipes/${id}`)
      .set("Origin", ORIGIN)
      .send({ sourceUrl: "https://example.com/soup" })
      .expect(200);
    const cleared = await alice.agent
      .patch(`/api/recipes/${id}`)
      .set("Origin", ORIGIN)
      .send({ sourceUrl: null })
      .expect(200);
    expect(cleared.body.recipe.sourceUrl).toBeUndefined();

    // Pasted-recipe import (mock AI provider in tests).
    const pasted = await alice.agent
      .post("/api/recipes/import-text")
      .set("Origin", ORIGIN)
      .send({
        text: "Weeknight Chili\n1 lb beans\nSimmer for 30 minutes.",
        sourceUrl: "https://example.com/chili",
      })
      .expect(201);
    expect(pasted.body.recipe.title).toBe("Weeknight Chili");
    expect(pasted.body.recipe.sourceUrl).toBe("https://example.com/chili");
    await alice.agent
      .post("/api/recipes/import-text")
      .set("Origin", ORIGIN)
      .send({ text: "short" })
      .expect(400);
    await alice.agent.delete(`/api/recipes/${id}`).set("Origin", ORIGIN).expect(204);
    await alice.agent.get(`/api/recipes/${id}`).expect(404);
  });

  it("rejects unknown fields and other users' folders", async () => {
    const { agent } = await signIn("strict@example.com");
    await agent
      .post("/api/recipes")
      .set("Origin", ORIGIN)
      .send({ title: "x", userId: "someone-else" })
      .expect(400);
    await agent
      .post("/api/recipes")
      .set("Origin", ORIGIN)
      .send({ title: "x", folderIds: ["00000000-0000-4000-8000-000000000000"] })
      .expect(404);

    // Scanned-PDF import: in-memory, with a larger body cap on that route only.
    const page = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60)]);
    await request(app)
      .post("/api/recipes/import-pdf")
      .set("Origin", ORIGIN)
      .send({ pages: [page.toString("base64")] })
      .expect(401);

    const res = await agent
      .post("/api/recipes/import-pdf")
      .set("Origin", ORIGIN)
      .send({ pages: [page.toString("base64")] })
      .expect(201);
    expect(res.body.recipe.title).toMatch(/mock/i);
    expect(res.body.recipe.sourceUrl).toBeUndefined();

    await agent
      .post("/api/recipes/import-pdf")
      .set("Origin", ORIGIN)
      .send({ pages: [Buffer.from("%PDF-1.7 not a jpeg").toString("base64")] })
      .expect(400);
    await agent
      .post("/api/recipes/import-pdf")
      .set("Origin", ORIGIN)
      .send({ pages: ["A".repeat(4_300_000)] })
      .expect(413);
    // The larger limit applies to this route only; everything else keeps the 128 KB cap.
    await agent
      .post("/api/recipes/import-text")
      .set("Origin", ORIGIN)
      .send({ text: "x".repeat(200_000) })
      .expect(413);
  });

  it("rejects recipes too large to store safely", async () => {
    const { agent } = await signIn("big@example.com");
    const instructions = Array.from({ length: 22 }, (_, i) => ({
      stepNumber: i + 1,
      text: "x".repeat(5000),
    }));
    const res = await agent
      .post("/api/recipes")
      .set("Origin", ORIGIN)
      .send({ title: "Huge", instructions })
      .expect(400);
    expect(res.body.error).toMatch(/too large/);
  });

  it("maintains folder paths on move and detaches recipes on delete", async () => {
    const { agent, user } = await signIn("folders@example.com");
    const mk = async (name: string, parentId?: string) =>
      (await agent.post("/api/folders").set("Origin", ORIGIN).send({ name, parentId }).expect(201))
        .body.folder;
    const a = await mk("A", user.rootFolderId);
    const b = await mk("B", a.id);
    const c = await mk("C", user.rootFolderId);

    await agent
      .patch(`/api/folders/${a.id}/move`)
      .set("Origin", ORIGIN)
      .send({ newParentId: b.id })
      .expect(400);
    const moved = await agent
      .patch(`/api/folders/${a.id}/move`)
      .set("Origin", ORIGIN)
      .send({ newParentId: c.id })
      .expect(200);
    expect(moved.body.folder.path).toBe(`${c.path}/${a.id}`);
    const bAfter = (await agent.get(`/api/folders/${b.id}`)).body.folder;
    expect(bAfter.path).toBe(`${c.path}/${a.id}/${b.id}`);
    expect(bAfter.depth).toBe(3);

    const r = (
      await agent
        .post("/api/recipes")
        .set("Origin", ORIGIN)
        .send({ title: "In B", folderIds: [b.id] })
        .expect(201)
    ).body.recipe;
    await agent.delete(`/api/folders/${a.id}`).set("Origin", ORIGIN).expect(204);
    await agent.get(`/api/folders/${b.id}`).expect(404);
    expect((await agent.get(`/api/recipes/${r.id}`)).body.recipe.folderIds).toEqual([]);
    await agent.delete(`/api/folders/${user.rootFolderId}`).set("Origin", ORIGIN).expect(400);
  });

  it("invalidates sessions after sign-out-everywhere", async () => {
    const { agent } = await signIn("revoke@example.com");
    await agent.get("/api/me").expect(200);
    await agent.post("/api/me/sign-out-everywhere").set("Origin", ORIGIN).expect(200);
    await agent.get("/api/me").expect(401);
  });
});
