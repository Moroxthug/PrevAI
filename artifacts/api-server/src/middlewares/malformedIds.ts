// /api/quotes/1, /api/invoices/abc: an id in the URL that is no id at all.
// Postgres refuses to compare a uuid column with "1" (22P02), the handler's
// catch-all answered 500, and every 500 pages the operator — so anybody
// typing or probing URLs could set off the alerts. Such a request is a plain
// 404: nothing has that id.
//
// Done once here instead of in ~120 handlers: the pool notes the value
// Postgres refused during this request, and a 500 that follows is answered as
// 404 when that value came from the path. Anything else stays a 500.

import { AsyncLocalStorage } from "node:async_hooks";
import type { RequestHandler } from "express";
import { pool } from "@workspace/db";

type Refused = { value: string | null };
const current = new AsyncLocalStorage<Refused>();

/** The text Postgres would not read as a uuid, from `invalid input syntax for type uuid: "abc"`. */
function refusedUuid(err: unknown): string | null {
  const e = err as { code?: unknown; message?: unknown } | null;
  if (e?.code !== "22P02" || typeof e.message !== "string") return null;
  return /^invalid input syntax for type uuid: "(.*)"$/s.exec(e.message)?.[1] ?? null;
}

const query = pool.query.bind(pool) as (...args: unknown[]) => unknown;
pool.query = ((...args: unknown[]) => {
  const result = query(...args);
  const refused = current.getStore();
  if (refused && result instanceof Promise) {
    result.catch((err: unknown) => {
      refused.value ??= refusedUuid(err);
    });
  }
  return result;
}) as typeof pool.query;

export function malformedIds(): RequestHandler {
  return (req, res, next) => {
    const refused: Refused = { value: null };
    const json = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode === 500 && refused.value !== null && Object.values(req.params).flat().includes(refused.value)) {
        res.status(404);
        return json({ error: "Not found" });
      }
      return json(body);
    };
    current.run(refused, next);
  };
}
