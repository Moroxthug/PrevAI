// Phase 62 (docs/QA-VERIFICATION-PLAN.md): the route-matrix regression guard.
//
// Every rule below was true of the codebase when this landed. A new route that
// breaks one fails CI with the offending row; the fix is either to gate the
// route or to add an allowlist entry *with a reason* — never to loosen a rule.
// docs/ROUTE-MATRIX.md must be regenerated whenever routes change:
//   pnpm --filter @workspace/api-server route-matrix

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildRouteMatrix, renderMarkdown, MATRIX_PATH, type RouteRow } from "./route-matrix.js";

const rows = buildRouteMatrix();
const key = (r: RouteRow) => `${r.method} ${r.path}`;
const find = (method: string, path: string) => rows.find((r) => r.method === method && r.path === path);

/** Allowlist entry: a path pattern plus the reason it is exempt from a rule. */
type Allow = { match: RegExp; reason: string };
const allowed = (list: Allow[], r: RouteRow) => list.some((a) => a.match.test(key(r)));
const violations = (filter: (r: RouteRow) => boolean, list: Allow[]) => rows.filter((r) => filter(r) && !allowed(list, r)).map(key);

// ── Rule 1: every route without requireAuth/requireApiKey/requireAdmin is deliberately public ──

const PUBLIC_ROUTES: Allow[] = [
  { match: /^POST \/api\/(payments\/(connect-)?webhook|webhooks\/(financeit|resend)|whatsapp\/webhook|meta-lead-ads\/webhook)$/, reason: "inbound provider webhook — signature verified (Rule 7)" },
  { match: /^GET \/api\/(whatsapp|meta-lead-ads)\/webhook$/, reason: "Meta hub.challenge verification handshake (hub.verify_token checked)" },
  { match: /^GET \/api\/healthz(\/db|\/ops)?$/, reason: "liveness/readiness/ops probes (Phase 69: /ops is rate limited and reveals counts + timestamps only)" },
  { match: /^GET \/api\/tax-profiles$/, reason: "static IVA regimes table for the quote builder; no data, cache-control 1 day" },
  { match: /^GET \/api\/settings\/registration$/, reason: "public 'is sign-up open' flag read by the auth pages" },
  { match: /^GET \/api\/payments\/plans$/, reason: "public pricing table" },
  { match: /^GET \/api\/cron\/evening$/, reason: "AGENDA-1: second Vercel cron (crew reminders) — same Bearer $CRON_SECRET check as the tick" },
  { match: /^GET \/api\/calendar\/feed\/:token\.ics$/, reason: "AGENDA-1: published .ics — only the SHA-256 of the token is stored, rate limited, schedule only (no invoices/quotes)" },
  { match: /^GET \/api\/cron\/tick$/, reason: "Vercel cron — handler checks `Authorization: Bearer $CRON_SECRET` itself" },
  { match: /^GET \/api\/storage\/public-objects\/\*filePath$/, reason: "public bucket (logos etc.) by design" },
  { match: /^GET \/api\/support\/admin-status$/, reason: "widget reads whether a human is online; no data" },
  { match: /^(GET|POST) \/api\/support\/conversations(\/:id\/(messages|request-human|close))?$/, reason: "anonymous support widget — per-conversation token via requireConversationAccess, IP rate limited" },
  { match: /^GET \/api\/team\/invite\/:token$/, reason: "invite preview — hashed token lookup, rate limited" },
  { match: /^(GET|POST|DELETE) \/api\/(i|sign|t)\/:token/, reason: "customer/worker magic links — hashed token lookup, rate limited (Rule 6)" },
  {
    match: /^(GET|POST) \/api\/portal\/:token/,
    reason: "CLI-1: area clienti — token hashato; oltre all'intestazione tutto vuole la sessione X-Portal-Session ottenuta col codice via email (5 tentativi, 10 minuti); ogni riga letta è del cliente del token e della sua impresa; IP rate limited",
  },
  {
    match: /^(GET|POST) \/api\/crew\/(pair(\/:code)?|request-link)$/,
    reason: "POCKET-3: il telefono della squadra non ha un account — il codice di abbinamento (6 caratteri, hash, 7 giorni, una volta sola) e il vecchio link si scambiano qui; 20 tentativi ogni 15 minuti per IP, l'anteprima non consuma niente",
  },
  { match: /^(GET|POST) \/api\/public\//, reason: "public quote widget + unsubscribe links — rate limited (Rule 6)" },
  { match: /^POST \/api\/contatti\/su-misura$/, reason: "PREZZI-2: modulo pubblico del piano Su misura — limite per IP, campo esca per i bot, scrive solo una richiesta" },
  { match: /^POST \/api\/webhooks\/sdi\/:userId$/, reason: "A-1: notifiche dell'intermediario SdI — segreto per impresa confrontato con timingSafeEqual dentro l'adapter (Rule 7), IP rate limited" },
  {
    match: /^GET \/api\/commercialista\/:token(\/(prima-nota\.csv|pacchetto\.pdf))?$/,
    reason: "A-4: link in sola lettura per il commercialista — token hashato, scadenza, revoca, modulo acceso, ogni apertura registrata; IP rate limited, no-store e noindex",
  },
];

// ── Rule 2: every mutating session route names a permission ──────────────────

const PERMISSIONLESS_MUTATIONS: Allow[] = [
  { match: /^PUT \/api\/me\/marketing$/, reason: "EMAIL-2: the actor turns PrevAI's own news emails on/off for THEMSELF (art. 130 c.4 opt-out) — a right of every person, not an org permission" },
  { match: /^POST \/api\/attribuzione$/, reason: "FUNNEL-1: records once where the ACTOR first arrived from (entry page, referrer host, UTM) — the actor's own signup data, any role; never overwrites" },
  { match: /^POST \/api\/notifications\/read$/, reason: "marks the actor's own notifications read — any role" },
  { match: /^(POST|DELETE) \/api\/account\/deletion$/, reason: "APP-1c: the actor deletes (or keeps) their OWN account — a right of every person, not an org permission; POST re-checks the password and is rate limited" },
  { match: /^POST \/api\/account\/export(\/:id\/continue)?$/, reason: "GDPR-1: art. 20 is the owner's right, not a role permission — the handler only lets the business owner acting as themselves through (403 owner_only otherwise); POST re-checks the password, is rate limited and allowed once per 24 h" },
  { match: /^POST \/api\/storage\/uploads\/request-url$/, reason: "signed upload URL scoped to the acting org; the consuming route enforces its own permission" },
  { match: /^POST \/api\/team\/invite\/:token\/accept$/, reason: "the invitee is joining — has no role in the org yet" },
  { match: /^POST \/api\/team\/pending-invites\/:id\/accept$/, reason: "POCKET-1: chi accetta sta entrando e non ha ancora un ruolo nell'impresa; vale solo per un invito aperto e non scaduto intestato all'email con cui ha fatto l'accesso (404 per gli altri)" },
  { match: /^POST \/api\/team\/code\/redeem$/, reason: "TEAM-1: chi scrive il codice sta entrando e non ha ancora un ruolo nell'impresa; il codice è a uso singolo, scade in 30 giorni e i tentativi sono limitati (10 ogni 15 minuti per IP)" },
  { match: /^POST \/api\/team\/switch$/, reason: "switches the actor's own active org" },
  { match: /^POST \/api\/app\/(events|feedback)$/, reason: "APP-5: the actor's own usage events and problem reports — any role, rate limited per user, writes only rows stamped with the acting org and actor" },
  { match: /^(POST|DELETE) \/api\/push\/subscriptions$|^POST \/api\/push\/test$|^PUT \/api\/push\/preferences$/, reason: "APP-2: the actor turns notifications on or off on their OWN browser, tests them on their own devices and picks their own kinds — any role, rate limited per user; what a push may carry is still cut by role at send time" },
  { match: /^PUT \/api\/today\/checklist\/:itemId$/, reason: "POCKET-2: la persona spunta le voci della PROPRIA lista di oggi (today_checks è per persona); un compito di cantiere si completa solo con il permesso jobs/edit, controllato nel servizio (403)" },
  { match: /^(PUT|DELETE) \/api\/home$/, reason: "APP-7: the actor arranges their OWN home — any role; the layout is cut to what the role may see before saving, so it can never reveal anything" },
  { match: /^POST \/api\/feedback$/, reason: "POCKET-5: «Invia un parere» dall'app — la nota della persona stessa, qualunque ruolo, limitata a 20 l'ora per persona; scrive solo una riga di app_feedback con l'impresa e la persona che agiscono" },
  { match: /^PUT \/api\/me\/preferences$/, reason: "POCKET-5: la persona sceglie le PROPRIE impostazioni dell'app (voce, Profilo, la sua Home) — qualunque ruolo; la riga è per impresa × persona e non mostra niente a nessun altro" },
  {
    match: /^POST \/api\/studio\//,
    reason: "A-6: il professionista agisce come persona, non con un ruolo in un'organizzazione — il middleware `studio` chiede la 2FA sull'account, e ogni rotta su un cliente passa da incaricoPerProfessionista (incarico suo, professionista operativo, incarico attivo)",
  },
];

// ── Rule 3: feature entry points check the plan flag ─────────────────────────
// Policy (Phase 62): the route that *creates* a gated resource or *connects* an
// integration checks the flag; reading/editing/deleting rows that already exist
// is allowed after a downgrade so nobody is locked out of their own data.

const FEATURE_ENTRY_ROUTES: [string, string, string][] = [
  ["POST", "/api/contracts/from-quote/:quoteId", "contracts"],
  ["POST", "/api/jobs", "jobs"],
  ["POST", "/api/jobs/:id/change-orders", "jobs"],
  ["POST", "/api/jobs/:id/costs", "costs"],
  ["POST", "/api/costs/receipts", "costs"],
  ["POST", "/api/invoices", "invoicing"],
  ["POST", "/api/jobs/:id/invoices", "invoicing"],
  ["POST", "/api/invoices/:id/send", "invoicing"],
  ["POST", "/api/invoices/:id/credit-note", "invoicing"],
  ["POST", "/api/team/workers", "team_time"],
  ["POST", "/api/team/workers/:wid/invite", "team_time"],
  ["POST", "/api/team/equipment", "team_time"],
  ["POST", "/api/jobs/:id/time-entries", "team_time"],
  ["POST", "/api/assistant/conversations/:id/messages", "assistant"],
  ["GET", "/api/analytics/company", "analytics_pro"],
  ["POST", "/api/team/members/invite", "team_accounts"],
  ["GET", "/api/calendar/:provider/connect", "calendar_sync"],
  ["POST", "/api/invoice-payments/connect/onboard", "invoice_card_payments"],
  ["POST", "/api/developer/api-keys", "public_api"],
  ["POST", "/api/developer/webhooks", "public_api"],
  ["GET", "/api/email-connections/:provider/connect", "gmail_send"],
  ["GET", "/api/meta-lead-ads/connect", "meta_lead_ads"],
];

// ── Rule 4: every `:param` handler is tied to the acting org ─────────────────

const UNSCOPED_PARAM_ROUTES: Allow[] = [
  {
    match: /^(GET|POST) \/api\/studio\/incarichi\/:id/,
    reason: "A-6: scoping per professionista, non per org — incaricoPerProfessionista filtra su professionista_id dell'utente che agisce e, per i dati, su incarico attivo e servizio ancora acceso per il cliente",
  },
  { match: /^POST \/api\/team\/invite\/:token\/accept$/, reason: "looked up by hashed invite token and matched against the actor's email — there is no org to scope by yet" },
];

// ── Rule 5: list endpoints exclude archived rows ─────────────────────────────

const ARCHIVE_EXCEPTIONS: Allow[] = [
  { match: /^GET \/api\/clients$/, reason: "virtual aggregation over quotes (Phase 47's documented exception)" },
  { match: /^GET \/api\/invoices$/, reason: "invoicesForUser() in invoices/service.ts filters isNull(archivedAt)" },
  { match: /^GET \/api\/(invoices|v1\/public)\/clients$/, reason: "clients pickers keep parity with /api/clients — archived clients stay selectable" },
];

describe("route matrix (Phase 62)", () => {
  it("parses a sane number of routes", () => {
    expect(rows.length).toBeGreaterThan(280);
    expect(new Set(rows.map((r) => r.file)).size).toBeGreaterThan(40);
  });

  it("rule 1: every route without auth middleware is on the public allowlist", () => {
    expect(violations((r) => r.auth === "none", PUBLIC_ROUTES)).toEqual([]);
  });

  it("rule 1b: nothing on the public allowlist has quietly grown auth (keep the list honest)", () => {
    const stale = PUBLIC_ROUTES.filter((a) => !rows.some((r) => r.auth === "none" && a.match.test(key(r)))).map((a) => a.match.source);
    expect(stale).toEqual([]);
  });

  it("rule 2: every mutating session route names a permission", () => {
    expect(violations((r) => r.auth === "session" && r.mutating && !r.permission, PERMISSIONLESS_MUTATIONS)).toEqual([]);
  });

  it("rule 2b: every public-API route is permissioned and rate limited", () => {
    const bad = rows.filter((r) => r.auth === "apiKey" && (!r.permission || !r.rateLimit)).map(key);
    expect(bad).toEqual([]);
  });

  it("rule 3: feature entry points check the plan flag", () => {
    const missing: string[] = [];
    for (const [method, path, feature] of FEATURE_ENTRY_ROUTES) {
      const row = find(method, path);
      if (!row) missing.push(`${method} ${path} (route not found — update FEATURE_ENTRY_ROUTES)`);
      else if (!row.featureGate?.includes(feature) && !row.featureGate?.startsWith("require") && !row.featureGate?.startsWith("assert")) missing.push(`${method} ${path} → ${row.featureGate ?? "no gate"} (expected ${feature})`);
    }
    expect(missing).toEqual([]);
  });

  it("rule 4: every :param handler scopes by the acting org", () => {
    expect(violations((r) => r.tenantScope === "NONE", UNSCOPED_PARAM_ROUTES)).toEqual([]);
  });

  it("rule 5: list endpoints over archivable tables exclude archived rows", () => {
    expect(violations((r) => r.archived !== null && r.archived.status !== "ok", ARCHIVE_EXCEPTIONS)).toEqual([]);
  });

  it("rule 6: every public token route is rate limited and never compares secrets with ===", () => {
    const tokenRoutes = rows.filter((r) => r.auth === "none" && r.tokenCompare !== null);
    expect(tokenRoutes.length).toBeGreaterThan(20);
    expect(tokenRoutes.filter((r) => !r.rateLimit).map(key)).toEqual([]);
    expect(rows.filter((r) => r.tokenCompare === "PLAIN").map(key)).toEqual([]);
  });

  it("rule 7: every inbound webhook verifies its signature", () => {
    const byPath = new Map<string, RouteRow[]>();
    for (const r of rows) if (r.webhookVerify !== null) byPath.set(r.path, [...(byPath.get(r.path) ?? []), r]);
    expect(byPath.size).toBeGreaterThanOrEqual(5);
    // app.ts verifies WhatsApp/Meta before express.json() and calls next() into
    // the router's own POST — so at least one registration per path must verify.
    const unverified = [...byPath].filter(([, group]) => !group.some((r) => r.webhookVerify !== "NONE")).map(([p]) => p);
    expect(unverified).toEqual([]);
  });

  it("docs/ROUTE-MATRIX.md is up to date", () => {
    const committed = readFileSync(MATRIX_PATH, "utf8").replace(/\r\n/g, "\n");
    expect(committed).toBe(renderMarkdown(rows));
  });
});
