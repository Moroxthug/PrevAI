// A session whose account has no verified email gets nothing from the API
// (403 email_not_verified), even though sign-in already refuses such accounts.

import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { db, authUsersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { startServer, stopServer, createOrg, cleanupAll, type TestUser } from "./harness.js";

let owner: TestUser;

beforeAll(async () => {
  await startServer();
  owner = await createOrg();
});

afterAll(async () => {
  await cleanupAll();
  await stopServer();
});

describe("email verification gate", () => {
  test("unverified account is refused, verified one gets through", async () => {
    expect((await owner.api("/api/quotes")).status).toBe(200);

    await db.update(authUsersTable).set({ emailVerified: false }).where(eq(authUsersTable.id, owner.userId));
    const blocked = await owner.api("/api/quotes");
    expect(blocked.status).toBe(403);
    expect(blocked.body.error).toBe("email_not_verified");

    await db.update(authUsersTable).set({ emailVerified: true }).where(eq(authUsersTable.id, owner.userId));
    expect((await owner.api("/api/quotes")).status).toBe(200);
  });
});
