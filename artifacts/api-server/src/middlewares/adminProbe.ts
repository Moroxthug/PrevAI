// Somebody trying the admin console. The web app never calls /api/admin for
// anybody but the admin, so a run of refusals there is a person or a script
// looking for a way in. On 2026-12-27 a throwaway account swept some 45 admin
// routes and nothing told the operator (every one answered 403, as it should).
//
// Mounted on /api/admin ahead of every router: the eleventh refusal in a
// quarter of an hour from one address pages the operator, once, and that
// address gets 429 on the console's routes until the window ends.

import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth";
import { sendOpsAlert } from "../lib/ops";
import { refusalLimiter } from "../lib/rateLimit";

const WINDOW_MINUTES = 15;

export const adminProbeLimiter = refusalLimiter({
  name: "admin.adminProbeLimiter",
  windowMs: WINDOW_MINUTES * 60 * 1000,
  max: 10,
  message: "Too many requests. Please wait a few minutes and try again.",
  // The owner whose account has no second step yet is refused too (routes/admin.ts): not a probe.
  refused: (res) => !res.locals.adminNeedsTwoFactor,
  onLimit: async (req, refusals) => {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) }).catch(() => null);
    await sendOpsAlert("Admin console probed", [
      `More than ${refusals} refused requests to /api/admin in ${WINDOW_MINUTES} minutes from ${req.ip ?? "an unknown address"}.`,
      session ? `Signed in as user ${session.user.id}.` : "Not signed in.",
      `Last request: ${req.method} ${req.originalUrl.split("?")[0]}`,
      `User agent: ${String(req.headers["user-agent"] ?? "none").slice(0, 200)}`,
      `That address gets 429 on /api/admin until the ${WINDOW_MINUTES} minutes are over. To shut it out of the whole site, block it in the Vercel Firewall.`,
    ]);
  },
});
