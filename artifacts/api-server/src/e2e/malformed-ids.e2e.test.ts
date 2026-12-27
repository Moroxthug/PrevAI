// A hand-typed or probing URL — /api/quotes/1, /api/invoices/abc — must be
// answered as a client error, never as a 500: every 500 pages the operator.
//
// Walks the whole route matrix (scripts/route-matrix.ts), puts a value that is
// no id of any kind in each path parameter, and calls the route as the owner of
// an account with every feature on, so the request gets as far as the handler.

import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { buildRouteMatrix } from "../../scripts/route-matrix.js";
import { startServer, stopServer, createOrg, seedQuote, cleanupAll, type TestUser } from "./harness.js";

const JUNK = ["1", "abc"];

describe("malformed ids in the path", () => {
  let base: string;
  let owner: TestUser;
  beforeAll(async () => {
    base = await startServer();
    owner = await createOrg();
  });
  afterAll(async () => {
    await cleanupAll();
    await stopServer();
  });

  test("an id that is no id is a 404, and a real one still opens", async () => {
    const quote = await seedQuote(owner.userId);
    const junk = await owner.api("/api/quotes/1");
    expect(junk.status).toBe(404);
    expect(junk.body).toEqual({ error: "Not found" });
    expect((await owner.api("/api/invoices/abc")).status).toBe(404);
    expect((await owner.api("/api/contracts/undefined")).status).toBe(404);
    // Under a quote that exists, where the handler gets past the first lookup.
    expect((await owner.api(`/api/quotes/${quote.id}/variants/abc`, { method: "DELETE" })).status).toBe(404);
    expect((await owner.api("/api/quotes/00000000-0000-0000-0000-000000000000")).status).toBe(404);
    expect((await owner.api(`/api/quotes/${quote.id}`)).status).toBe(200);
  });

  const routes = buildRouteMatrix().filter((r) => r.hasParams);

  test("the matrix found the routes that take a parameter", () => {
    expect(routes.length).toBeGreaterThan(200);
  });

  test("no route answers 5xx", async () => {
    const failures: string[] = [];
    for (const route of routes) {
      const method = route.method === "ALL" ? "GET" : route.method;
      for (const junk of JUNK) {
        const path = route.path.replace(/:[A-Za-z]+/g, junk);
        // Not through the harness client: a redirect to the web app must not be followed.
        const res = await fetch(`${base}${path}`, {
          method,
          redirect: "manual",
          headers: { authorization: `Bearer ${owner.token}`, ...(method === "GET" ? {} : { "content-type": "application/json" }) },
          body: method === "GET" ? undefined : "{}",
        });
        await res.arrayBuffer();
        if (res.status >= 500) failures.push(`${method} ${path} → ${res.status}`);
      }
    }
    expect(failures).toEqual([]);
  });
});
