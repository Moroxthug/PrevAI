import { vi } from "vitest";

// Refuse to run without a real database — and refuse the linked production
// project unless explicitly allowed (Phase 63 ran against it once because no
// staging project existed yet; see docs/QA-VERIFICATION-PLAN.md §3).
if (!process.env.DATABASE_URL) {
  throw new Error("E2E: DATABASE_URL is not set. Create .env.staging (see vitest.e2e.config.ts) or export the variables.");
}
// V2-3: without a Supabase project (the staging rehearsal runs on a plain
// Postgres), PDFs and logos go to an in-memory bucket (src/e2e/storageStub.ts).
if (!process.env.SUPABASE_URL) {
  const { STORAGE_STUB_URL } = await import("./src/e2e/storageStub.js");
  process.env.SUPABASE_URL = STORAGE_STUB_URL;
  process.env.SUPABASE_SERVICE_ROLE_KEY ??= "e2e-storage-stub-key";
  process.env.E2E_STORAGE_STUB = "1";
} else if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error("E2E: SUPABASE_SERVICE_ROLE_KEY is required with SUPABASE_URL (PDFs are written to storage).");
}

process.env.BETTER_AUTH_SECRET ??= "e2e-secret-not-for-production-use-0000";
process.env.TOKEN_ENCRYPTION_KEY ??= "0".repeat(64);
process.env.CRON_SECRET ??= "e2e-cron-secret";
process.env.LOG_LEVEL ??= "warn";
// SEC-2: the rate limiters count in memory here — several suites and QA sweeps
// share the staging database and 127.0.0.1, and shared counters would make one
// run trip another's limits. limits.e2e.test.ts turns the shared store on itself.
process.env.RATE_LIMIT_STORE ??= "memory";
// QUAL-1: the files share one module cache (isolate: false), so the memory
// counters would carry over from the previous file — start each one at zero.
{
  const { resetMemoryCounters } = await import("./src/lib/rateLimitStore.ts");
  resetMemoryCounters();
}

// Phase 64: the inbound-webhook tests sign requests with these. Real values
// from .env.staging win (`??=`); the tests read process.env, so either works.
// The Stripe key only has to exist — constructEvent is local HMAC math.
process.env.STRIPE_SECRET_KEY ??= "sk_test_e2e_not_a_real_key";
process.env.STRIPE_WEBHOOK_SECRET ??= "whsec_e2e_platform_secret";
process.env.STRIPE_CONNECT_WEBHOOK_SECRET ??= "whsec_e2e_connect_secret";
// Phase 65: the WhatsApp client reads these at import time; with them set the
// template/OTP sends actually hit graph.facebook.com — which integrations.e2e
// answers from a stub (src/e2e/vendorStub.ts). Real values from .env.staging win.
process.env.WHATSAPP_ACCESS_TOKEN ??= "e2e-whatsapp-token";
process.env.WHATSAPP_PHONE_NUMBER_ID ??= "e2e-phone-id";
process.env.WHATSAPP_REVIEW_REQUEST_TEMPLATE ??= "quoteai_review_request";
process.env.WHATSAPP_LEAD_FOLLOWUP_TEMPLATE ??= "quoteai_lead_followup";
process.env.WHATSAPP_PHOTO_SHARE_TEMPLATE ??= "quoteai_photo_share";
process.env.WHATSAPP_APP_SECRET ??= "e2e-whatsapp-app-secret";
process.env.META_APP_SECRET ??= "e2e-meta-app-secret";
process.env.RESEND_WEBHOOK_SECRET ??= "whsec_" + Buffer.from("e2e-resend-webhook-secret-bytes").toString("base64");

// Deterministic by default: every AI call path has a fallback on error, and
// we want to exercise the fallback, not pay for (and wait on) real models.
// The client is built at import time and refuses to exist without a key, so
// point it at a closed local port: every call fails instantly with
// ECONNREFUSED and the caller takes its fallback branch.
if (!process.env.E2E_REAL_AI) {
  delete process.env.GROQ_API_KEY;
  delete process.env.OPENAI_API_KEY;
  process.env.AI_INTEGRATIONS_OPENAI_API_KEY = "e2e-no-ai";
  process.env.AI_INTEGRATIONS_OPENAI_BASE_URL = "http://127.0.0.1:9/v1";
}

// Outbound email is mocked at the SDK boundary so the send paths run (and
// the code that gates on RESEND_API_KEY being present runs too) without a
// single real email leaving. `sentEmails` lets tests assert on what would
// have gone out.
process.env.RESEND_API_KEY = "re_e2e_mock";
// V2-4: la verifica del catalogo incentivi non deve chiamare i siti ufficiali dalla suite.
process.env.INCENTIVES_SOURCE_FETCH = "off";
vi.mock("resend", async () => {
  const { sentEmails } = await import("./src/e2e/mailbox.ts");
  type Msg = { to: string | string[]; subject: string; from: string; html?: string; text?: string; headers?: Record<string, string> };
  const keep = (msg: Msg, batch?: boolean) => {
    sentEmails.push({ to: Array.isArray(msg.to) ? msg.to : [msg.to], subject: msg.subject, from: msg.from, html: msg.html ?? msg.text ?? "", headers: msg.headers, batch });
    return { id: `e2e-${sentEmails.length}` };
  };
  class Resend {
    emails = { send: async (msg: Msg) => ({ data: keep(msg), error: null }) };
    batch = { send: async (msgs: Msg[]) => ({ data: { data: msgs.map((m) => keep(m, true)) }, error: null }) };
  }
  return { Resend };
});

// Phase 65: no request may leave the suite toward a vendor API. Every known
// vendor host is answered by src/e2e/vendorStub.ts — by default with a 599
// that the clients treat as a failure — and integrations.e2e.test.ts swaps in
// scripted answers per test. Our own server and Supabase pass through.
{
  const { installVendorStubs, stubHost, json } = await import("./src/e2e/vendorStub.ts");
  installVendorStubs();
  for (const host of [
    "https://graph.facebook.com/",
    "https://gmail.googleapis.com/",
    "https://www.googleapis.com/",
    "https://oauth2.googleapis.com/",
    "https://graph.microsoft.com/",
    "https://login.microsoftonline.com/",
    "https://oauth.platform.intuit.com/",
    "https://developer.api.intuit.com/",
    "https://googleads.googleapis.com/",
  ]) {
    stubHost(host, (req) => json(599, { error: "e2e: unscripted vendor call", url: req.url }));
  }
}
