// What the 2026-12-27 probe did, and what answers it now: an account on a
// throwaway mailbox (lib/signupEmail.ts) and a sweep of the admin console
// (middlewares/adminProbe.ts). Its guessed ids are in malformed-ids.e2e.test.ts.

import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { db, authUsersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { startServer, stopServer, createOrg, cleanupAll, api } from "./harness.js";
import { emailsTo } from "./mailbox.js";

const savedOpsEmail = process.env.OPS_ALERT_EMAIL;

describe("probing", () => {
  beforeAll(startServer);
  afterAll(async () => {
    process.env.OPS_ALERT_EMAIL = savedOpsEmail;
    await cleanupAll();
    await stopServer();
  });

  test("no account on a throwaway mailbox or on a domain without mailboxes", async () => {
    for (const domain of ["guerrillamailblock.com", "example.com"]) {
      const email = `e2e-probe-${randomUUID().slice(0, 8)}@${domain}`;
      const res = await api("/api/auth/sign-up/email", { body: { name: "Test User", email, password: "a-long-enough-password" } });
      expect(res.status, domain).toBe(400);
      expect(res.body.code, domain).toBe("EMAIL_NOT_ACCEPTED");
      expect(await db.select().from(authUsersTable).where(eq(authUsersTable.email, email))).toHaveLength(0);
      expect(emailsTo(email)).toHaveLength(0);
    }
  });

  test("a sweep of the admin console pages the operator once and is then cut off", async () => {
    const opsEmail = `ops-probe-${randomUUID().slice(0, 8)}@example.invalid`;
    process.env.OPS_ALERT_EMAIL = opsEmail;
    const stranger = await createOrg();

    for (let i = 0; i < 10; i++) expect((await stranger.api("/api/admin/users")).status).toBe(403);
    expect(emailsTo(opsEmail)).toHaveLength(0);

    // The eleventh, on an admin route of another router, with no session at all: the count is by address.
    expect((await api("/api/admin/campaigns")).status).toBe(429);
    expect((await stranger.api("/api/admin/grant-plan", { method: "POST", body: {} })).status).toBe(429);

    const alerts = emailsTo(opsEmail);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]!.subject).toBe("[PrevAI ops] Admin console probed");
    expect(alerts[0]!.html).toContain("GET /api/admin/campaigns");

    // Only the console is closed to that address: the account's own work goes on.
    expect((await stranger.api("/api/quotes")).status).toBe(200);
  });
});
