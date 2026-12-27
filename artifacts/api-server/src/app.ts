import express, { type Express, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import { toNodeHandler } from "better-auth/node";
import multer from "multer";
import { db, quotesTable, businessProfilesTable, authUsersTable, emailEventsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { auth, getTrustedOrigins } from "./lib/auth";
import { nativeAppCors, isNativeAppOrigin } from "./lib/nativeApp";
import { pianoDaPrezzo } from "./routes/payments.js";
import { PREZZI_PIANI, PREVENTIVI_SINGOLI } from "@workspace/config";
import { accreditaPacchetto } from "./quotes/quota";
import { sendSubscriptionEmail } from "./lib/email";
import { sendGa4Purchase } from "./lib/ga4";

/** GA4 `purchase` for a paid PrevAI Checkout Session (plan, pack or add-on). Never throws. */
async function sendPurchaseToGa4(
  session: { id?: string; payment_status?: string | null; amount_total?: number | null; currency?: string | null; metadata?: Record<string, string> | null },
  itemId: string,
): Promise<void> {
  if (!session.id || session.payment_status !== "paid") return;
  await sendGa4Purchase({
    clientId: session.metadata?.gaClientId || undefined,
    userId: session.metadata?.userId || undefined,
    transactionId: session.id,
    valueCents: session.amount_total,
    currency: session.currency,
    itemId,
  });
}
import router from "./routes";
import "./automations";
import { logger } from "./lib/logger";
import { ipRateLimiter } from "./lib/rateLimit";
import { idempotency } from "./lib/idempotency";
import { malformedIds } from "./middlewares/malformedIds";
import { captureException, flush, installProcessHandlers, requestContext } from "./lib/errorTracking";
import { redactTokens } from "@workspace/error-reporting";

// Phase 69: report unhandled rejections / uncaught exceptions before the
// process (or the Vercel instance) goes down with them.
installProcessHandlers();

// Brute-force protection on credential-guessing endpoints. Keyed by IP (pre-auth,
// there's no user identity yet). Each action gets its OWN budget — sharing one
// bucket across sign-in/2FA/password-reset meant a handful of legitimate retries
// on one could silently starve the others, and the failure looked exactly like
// "invalid credentials" or "error sending" on the frontend instead of a clear
// rate-limit message.
const signInRateLimiter = ipRateLimiter({
  name: "app.signInRateLimiter",
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: "Too many sign-in attempts. Please wait a few minutes and try again.",
});
const twoFactorRateLimiter = ipRateLimiter({
  name: "app.twoFactorRateLimiter",
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: "Too many verification attempts. Please wait a few minutes and try again.",
});
const passwordResetRateLimiter = ipRateLimiter({
  name: "app.passwordResetRateLimiter",
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many password reset requests. Please wait a few minutes and try again.",
});
// Anything that sends an email on request (sign-up welcome/verification,
// re-send verification, 2FA email OTP) is an email-bombing vector as well as
// an enumeration one, so it gets the same tight budget as password reset.
const emailSendingRateLimiter = ipRateLimiter({
  name: "app.emailSendingRateLimiter",
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many requests. Please wait a few minutes and try again.",
});
// Phase 64: better-auth's own limiter only runs in production (per instance);
// these are ours and run everywhere, keyed on the exact paths the client
// calls. `/forget-password` was renamed `/request-password-reset` upstream —
// the frontend calls the new name, so the old key alone protected nothing.
const AUTH_RATE_LIMITERS: Record<string, ReturnType<typeof ipRateLimiter>> = {
  "/api/auth/sign-in/email": signInRateLimiter,
  "/api/auth/sign-up/email": emailSendingRateLimiter,
  "/api/auth/send-verification-email": emailSendingRateLimiter,
  "/api/auth/two-factor/send-otp": emailSendingRateLimiter,
  "/api/auth/two-factor/verify-totp": twoFactorRateLimiter,
  "/api/auth/two-factor/verify-backup-code": twoFactorRateLimiter,
  "/api/auth/two-factor/verify-otp": twoFactorRateLimiter,
  "/api/auth/two-factor/enable": twoFactorRateLimiter,
  "/api/auth/two-factor/disable": twoFactorRateLimiter,
  "/api/auth/forget-password": passwordResetRateLimiter,
  "/api/auth/request-password-reset": passwordResetRateLimiter,
  "/api/auth/reset-password": passwordResetRateLimiter,
  "/api/auth/change-password": passwordResetRateLimiter,
};

const app: Express = express();

// Vercel terminates TLS and proxies requests — without this, req.ip resolves
// to Vercel's edge IP for every request, breaking both IP-based rate limiting
// and abuse-investigation logging (all visitors would look identical).
app.set("trust proxy", 1);

// ── Security headers (Phase 64) ──────────────────────────────────────────────
// The static frontend gets its headers (incl. the page CSP) from vercel.json;
// this covers every /api response, which Vercel serves from the function and
// never touches. A JSON/PDF API needs no page CSP — it needs to never be
// framed, never be sniffed into another type, and never leak a token link
// (/api/i/:token, /api/sign/:token) through Referer.
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Content-Security-Policy", "frame-ancestors 'none'");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  next();
});

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          // No query string (reset/unsubscribe tokens) and no public-link token (SEC-3).
          url: redactTokens(req.url?.split("?")[0] ?? ""),
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

// POCKET-1: CORS dell'app del telefono (bearer, niente cookie) — prima dell'handler di accesso,
// che risponde alle sue richieste prima del middleware CORS generale qui sotto.
app.use(nativeAppCors());

// ── Better Auth handler — must be before express.json() ──────────────────────
// Use raw middleware to avoid Express 5 wildcard syntax issues
app.use((req, res, next): void => {
  if (req.url?.startsWith("/api/auth/") || req.url === "/api/auth") {
    const pathOnly = req.url.split("?")[0];
    const limiter = AUTH_RATE_LIMITERS[pathOnly];
    if (limiter) {
      limiter(req, res, (err?: unknown) => {
        if (err) { next(err); return; }
        void toNodeHandler(auth)(req, res);
      });
      return;
    }
    void toNodeHandler(auth)(req, res);
    return;
  }
  next();
});

// ── Stripe webhook MUST be registered before express.json() ──────────────────
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const signature = req.headers["stripe-signature"];
    if (!signature) {
      res.status(400).json({ error: "Missing stripe-signature header" });
      return;
    }
    const sig = Array.isArray(signature) ? signature[0] : signature;

    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
      logger.error("STRIPE_WEBHOOK_SECRET not set — cannot verify webhook signature");
      res.status(500).json({ error: "Webhook secret not configured" });
      return;
    }

    let event: {
      type: string;
      data: {
        object: {
          id?: string;
          metadata?: Record<string, string>;
          payment_status?: string;
          customer?: string;
          mode?: string;
          status?: string;
          subscription?: string | null;
          cancel_at_period_end?: boolean | null;
          current_period_end?: number;
          plan?: { id?: string };
          items?: { data?: { current_period_end?: number; price?: { id?: string; lookup_key?: string | null; unit_amount?: number | null; recurring?: { interval?: string } | null } }[] };
        };
      };
    };

    try {
      const { getUncachableStripeClient } = await import("./stripeClient");
      const stripe = await getUncachableStripeClient();
      event = stripe.webhooks.constructEvent(req.body as Buffer, sig, webhookSecret) as typeof event;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error({ err }, "Stripe webhook signature verification failed");
      res.status(400).json({ error: `Webhook signature error: ${message}` });
      return;
    }



    // Shared helper: upsert subscription in DB, resolving user by customerId or email
    async function syncSubscription(customerId: string, price: { id?: string; lookup_key?: string | null } | undefined, status: string) {
      const priceId = price?.id;
      const planType = pianoDaPrezzo(price);
      if (!planType) {
        logger.warn({ customerId, priceId }, "Unknown price ID in subscription sync — skipping");
        return null;
      }
      const isActive = status === "active" || status === "trialing";

      // 1. Look up by stripeCustomerId already in DB
      const [existing] = await db
        .select({ userId: businessProfilesTable.userId })
        .from(businessProfilesTable)
        .where(eq(businessProfilesTable.stripeCustomerId, customerId));

      let userId = existing?.userId;

      // 2. Fallback: fetch customer from Stripe and look up by email
      if (!userId) {
        try {
          const { getUncachableStripeClient } = await import("./stripeClient");
          const stripe = await getUncachableStripeClient();
          const customer = await stripe.customers.retrieve(customerId);
          if (!customer.deleted && customer.email) {
            const [authUser] = await db
              .select({ id: authUsersTable.id })
              .from(authUsersTable)
              .where(eq(authUsersTable.email, customer.email));
            userId = authUser?.id;
          }
        } catch (fetchErr) {
          logger.error({ err: fetchErr }, "Failed to fetch Stripe customer for email lookup");
        }
      }

      if (!userId) {
        logger.warn({ customerId }, "Cannot resolve user for Stripe customer — skipping");
        return null;
      }

      await db
        .insert(businessProfilesTable)
        .values({
          userId,
          stripeCustomerId: customerId,
          subscriptionPlan: isActive ? planType : null,
          subscriptionStatus: isActive ? "active" : "cancelled",
        })
        .onConflictDoUpdate({
          target: businessProfilesTable.userId,
          set: {
            stripeCustomerId: customerId,
            subscriptionPlan: isActive ? planType : null,
            subscriptionStatus: isActive ? "active" : "cancelled",
          },
        });

      logger.info({ userId, customerId, planType, status }, "Subscription synced to DB");
      return { userId, planType, isActive };
    }

    // A-5: l'add-on Amministrazione è un secondo abbonamento dello stesso
    // cliente. I suoi eventi vanno al proprio flusso e **non** a quello del
    // piano: prima di A-5 un `customer.subscription.deleted` qualsiasi
    // riportava l'impresa al piano gratuito.
    // FUNNEL-7: 5 € per prendere una richiesta di un cliente. Flusso a parte:
    // niente piano né GA4 "purchase" di abbonamento. Se fallisce, 500 e Stripe
    // riprova (la riga in richieste_acquisti rende il giro idempotente).
    if (event.type === "checkout.session.completed" && event.data.object.metadata?.tipo === "richiesta_cliente") {
      try {
        const { pagamentoRichiestaCompletato } = await import("./richieste/pagamento");
        const esito = await pagamentoRichiestaCompletato(event.data.object as Parameters<typeof pagamentoRichiestaCompletato>[0]);
        logger.info({ sessionId: event.data.object.id, esito }, "Richiesta cliente: pagamento gestito");
        res.status(200).json({ received: true });
      } catch (richErr) {
        logger.error({ err: richErr }, "Webhook richiesta cliente: errore");
        res.status(500).json({ error: "Webhook processing error" });
      }
      return;
    }

    const addons = await import("./addons/amministrazione");
    if (event.type.startsWith("customer.subscription.") && addons.eAbbonamentoAddon(event.data.object)) {
      try {
        await addons.sincronizzaAbbonamento(event.data.object);
      } catch (addonErr) {
        logger.error({ err: addonErr }, "Webhook add-on: sincronizzazione fallita (non-fatal)");
      }
      res.status(200).json({ received: true });
      return;
    }
    if (event.type === "checkout.session.completed" && event.data.object.metadata?.addon === addons.ADDON) {
      // Attivazione immediata al ritorno dal pagamento, senza aspettare
      // `customer.subscription.created` (che arriva comunque ed è idempotente).
      try {
        const subscriptionId = event.data.object.subscription;
        if (subscriptionId) {
          const { getUncachableStripeClient } = await import("./stripeClient");
          const stripe = await getUncachableStripeClient();
          const sub = await stripe.subscriptions.retrieve(subscriptionId);
          await addons.sincronizzaAbbonamento(sub as unknown as import("./addons/amministrazione").AbbonamentoStripe);
        }
      } catch (addonErr) {
        logger.error({ err: addonErr }, "Webhook add-on: checkout completato ma sincronizzazione fallita (non-fatal)");
      }
      await sendPurchaseToGa4(event.data.object, `addon_${addons.ADDON}`);
      res.status(200).json({ received: true });
      return;
    }

    try {
      if (event.type === "checkout.session.completed") {
        const session = event.data.object;
        const quoteId = session.metadata?.quoteId;
        const userId = session.metadata?.userId;
        const planType = session.metadata?.planType;

        await sendPurchaseToGa4(session, planType || "unknown");

        if (quoteId) {
          await db
            .update(quotesTable)
            .set({ status: "unlocked", unlockedWithPlan: planType ?? null })
            .where(eq(quotesTable.id, quoteId));
          logger.info({ quoteId, planType }, "Quote unlocked via webhook");
        }

        // PREZZI-2: il pacchetto accredita i preventivi una volta sola per sessione.
        if (userId && planType === "pack_5" && session.payment_status === "paid") {
          const nuovo = await accreditaPacchetto(session.id as string, userId, PREVENTIVI_SINGOLI.pack_5.crediti);
          logger.info({ userId, nuovo }, "Pack credits via webhook");
        }

        if (userId && session.customer && session.mode === "subscription" && planType) {
          const customerId = session.customer as string;
          await db
            .insert(businessProfilesTable)
            .values({
              userId,
              stripeCustomerId: customerId,
              subscriptionPlan: planType,
              subscriptionStatus: "active",
            })
            .onConflictDoUpdate({
              target: businessProfilesTable.userId,
              set: {
                stripeCustomerId: customerId,
                subscriptionPlan: planType,
                subscriptionStatus: "active",
              },
            });
          logger.info({ userId, planType }, "Subscription activated via checkout webhook");

          try {
            const [authUser] = await db
              .select({ email: authUsersTable.email, name: authUsersTable.name })
              .from(authUsersTable)
              .where(eq(authUsersTable.id, userId));

            const email = authUser?.email;
            const name = authUser?.name || "Customer";

            if (email) {
              // A-5: prezzi da @workspace/config, non più ricopiati qui.
              const annuale = session.metadata?.billing === "annuale";
              const piano = PREZZI_PIANI[planType as keyof typeof PREZZI_PIANI];
              const info = piano ? { name: piano.nome, price: (annuale ? piano.annualeCents : piano.mensileCents) / 100, interval: annuale ? "year" : "month" } : undefined;
              if (info) {
                await sendSubscriptionEmail({
                  toEmail: email,
                  toName: name,
                  planName: info.name,
                  planPrice: info.price,
                  planInterval: info.interval,
                });
              }
            }
          } catch (emailErr) {
            logger.error({ err: emailErr }, "Failed to send subscription email (non-fatal)");
          }
        }
      }

      // ── Handle subscription created/updated (e.g. Stripe dashboard, portal) ──
      if (event.type === "customer.subscription.created" || event.type === "customer.subscription.updated") {
        const sub = event.data.object;
        const customerId = sub.customer as string;
        const price = sub.items?.data?.[0]?.price;
        const status = sub.status ?? "";
        if (customerId) {
          await syncSubscription(customerId, price, status);
        }
      }

      if (event.type === "customer.subscription.deleted") {
        const sub = event.data.object;
        if (sub.customer) {
          await db
            .update(businessProfilesTable)
            .set({ subscriptionStatus: "cancelled", subscriptionPlan: null })
            .where(eq(businessProfilesTable.stripeCustomerId, sub.customer as string));
          logger.info({ customer: sub.customer }, "Subscription cancelled via webhook");
        }
      }
    } catch (bizErr) {
      logger.error({ err: bizErr }, "Webhook business logic error (non-fatal)");
    }

    res.status(200).json({ received: true });
  }
);
// ─────────────────────────────────────────────────────────────────────────────

// ── Stripe Connect webhook (Phase 15: invoice card payments) ─────────────────
// Separate endpoint/secret from the platform webhook above: Connect events
// (checkout sessions and account updates on a connected account) are a
// distinct event stream in the Stripe Dashboard, not forwarded to the
// platform endpoint.
app.post(
  "/api/payments/connect-webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const signature = req.headers["stripe-signature"];
    if (!signature) { res.status(400).json({ error: "Missing stripe-signature header" }); return; }
    const sig = Array.isArray(signature) ? signature[0] : signature;

    const webhookSecret = process.env.STRIPE_CONNECT_WEBHOOK_SECRET;
    if (!webhookSecret) {
      logger.error("STRIPE_CONNECT_WEBHOOK_SECRET not set — cannot verify Connect webhook signature");
      res.status(500).json({ error: "Webhook secret not configured" });
      return;
    }

    let event: {
      type: string;
      account?: string;
      data: { object: { id?: string; metadata?: Record<string, string>; amount_total?: number; payment_status?: string; charges_enabled?: boolean; payouts_enabled?: boolean; details_submitted?: boolean } };
    };

    try {
      const { getUncachableStripeClient } = await import("./stripeClient");
      const stripe = await getUncachableStripeClient();
      event = stripe.webhooks.constructEvent(req.body as Buffer, sig, webhookSecret) as typeof event;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error({ err }, "Stripe Connect webhook signature verification failed");
      res.status(400).json({ error: `Webhook signature error: ${message}` });
      return;
    }

    try {
      if (event.type === "checkout.session.completed") {
        const session = event.data.object;
        const invoiceId = session.metadata?.invoiceId;
        if (invoiceId && session.payment_status === "paid" && typeof session.amount_total === "number") {
          const { db: database, invoicesTable: invTable, invoicePaymentsTable: payTable, stripeConnectAccountsTable: connTable } = await import("@workspace/db");
          const { eq: eqOp } = await import("drizzle-orm");
          const [inv] = await database.select().from(invTable).where(eqOp(invTable.id, invoiceId));
          // SEC-3: metadata is whatever the connected account wrote. Only the
          // invoice owner's own account can mark its invoice paid — otherwise any
          // company with Connect could "pay" someone else's invoice for 1 cent.
          const [conn] = inv ? await database.select().from(connTable).where(eqOp(connTable.userId, inv.userId)) : [];
          if (inv && (!conn || conn.stripeAccountId !== event.account)) {
            logger.warn({ invoiceId, account: event.account }, "Connect payment from an account that does not own the invoice — ignored");
          } else if (inv) {
            // Idempotent: a webhook retry must not double-record the same Checkout Session.
            const [already] = await database.select().from(payTable).where(eqOp(payTable.reference, session.id ?? ""));
            if (!already) {
              const { recordPayment } = await import("./invoices/service");
              await recordPayment({ invoiceId: inv.id, userId: inv.userId, amountCents: session.amount_total, method: "card", reference: session.id ?? "", sendReceipt: true });
              logger.info({ invoiceId, sessionId: session.id }, "Invoice paid by card via Stripe Connect");
            }
          }
        }
      }

      if (event.type === "account.updated" && event.account) {
        const { syncConnectAccountStatus } = await import("./invoices/stripeConnect");
        await syncConnectAccountStatus(event.account);
      }
    } catch (bizErr) {
      logger.error({ err: bizErr }, "Stripe Connect webhook business logic error (non-fatal)");
    }

    res.status(200).json({ received: true });
  }
);
// ─────────────────────────────────────────────────────────────────────────────

// ── WhatsApp webhook — verify Meta HMAC signature before express.json() ───────
app.post(
  "/api/whatsapp/webhook",
  express.raw({ type: "application/json" }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const appSecret = process.env.WHATSAPP_APP_SECRET;
    if (!appSecret) {
      logger.error("WHATSAPP_APP_SECRET not set — rejecting WhatsApp webhook POST to prevent spoofing");
      res.status(500).json({ error: "Webhook secret not configured" });
      return;
    }
    {
      const sigHeader = req.headers["x-hub-signature-256"];
      const sigStr = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
      if (!sigStr) {
        res.status(400).json({ error: "Missing x-hub-signature-256 header" });
        return;
      }
      const { createHmac, timingSafeEqual } = await import("node:crypto");
      const hmac = createHmac("sha256", appSecret).update(req.body as Buffer).digest("hex");
      const expected = Buffer.from(`sha256=${hmac}`);
      const actual = Buffer.from(sigStr);
      if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
        logger.error("WhatsApp webhook signature mismatch — request rejected");
        res.status(403).json({ error: "Forbidden" });
        return;
      }
    }
    try {
      req.body = JSON.parse((req.body as Buffer).toString("utf-8")) as unknown;
    } catch {
      res.status(400).json({ error: "Invalid JSON" });
      return;
    }
    next();
  }
);
// ─────────────────────────────────────────────────────────────────────────────

// ── Meta Lead Ads webhook — verify HMAC signature before express.json() ──────
// Same handshake as the WhatsApp webhook above (both are Meta Graph API
// webhooks): a `leadgen` field-change notification on a Page, signed with the
// app secret rather than a per-connection secret.
app.post(
  "/api/meta-lead-ads/webhook",
  express.raw({ type: "application/json" }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const appSecret = process.env.META_APP_SECRET;
    if (!appSecret) {
      logger.error("META_APP_SECRET not set — rejecting Meta Lead Ads webhook POST to prevent spoofing");
      res.status(500).json({ error: "Webhook secret not configured" });
      return;
    }
    {
      const sigHeader = req.headers["x-hub-signature-256"];
      const sigStr = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
      if (!sigStr) {
        res.status(400).json({ error: "Missing x-hub-signature-256 header" });
        return;
      }
      const { createHmac, timingSafeEqual } = await import("node:crypto");
      const hmac = createHmac("sha256", appSecret).update(req.body as Buffer).digest("hex");
      const expected = Buffer.from(`sha256=${hmac}`);
      const actual = Buffer.from(sigStr);
      if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
        logger.error("Meta Lead Ads webhook signature mismatch — request rejected");
        res.status(403).json({ error: "Forbidden" });
        return;
      }
    }
    try {
      req.body = JSON.parse((req.body as Buffer).toString("utf-8")) as unknown;
    } catch {
      res.status(400).json({ error: "Invalid JSON" });
      return;
    }
    next();
  }
);
// ─────────────────────────────────────────────────────────────────────────────

// ── Resend webhook — email delivery/bounce/complaint events ─────────────────
// Verifies the signature per the Svix standard used by Resend:
// signed content = "{svix-id}.{svix-timestamp}.{raw body}", HMAC-SHA256 with
// the RESEND_WEBHOOK_SECRET secret (format "whsec_<base64>").
app.post(
  "/api/webhooks/resend",
  express.raw({ type: "application/json" }),
  async (req: Request, res: Response): Promise<void> => {
    const webhookSecret = process.env.RESEND_WEBHOOK_SECRET;
    if (!webhookSecret) {
      logger.error("RESEND_WEBHOOK_SECRET not set — rejecting Resend webhook POST to prevent spoofing");
      res.status(500).json({ error: "Webhook secret not configured" });
      return;
    }

    const svixId = req.headers["svix-id"];
    const svixTimestamp = req.headers["svix-timestamp"];
    const svixSignature = req.headers["svix-signature"];
    const idStr = Array.isArray(svixId) ? svixId[0] : svixId;
    const tsStr = Array.isArray(svixTimestamp) ? svixTimestamp[0] : svixTimestamp;
    const sigStr = Array.isArray(svixSignature) ? svixSignature[0] : svixSignature;

    if (!idStr || !tsStr || !sigStr) {
      res.status(400).json({ error: "Missing svix-id, svix-timestamp or svix-signature header" });
      return;
    }

    const { createHmac, timingSafeEqual } = await import("node:crypto");
    const rawBody = req.body as Buffer;
    const signedContent = `${idStr}.${tsStr}.${rawBody.toString("utf-8")}`;
    const secretBytes = Buffer.from(webhookSecret.replace(/^whsec_/, ""), "base64");
    const expectedSig = createHmac("sha256", secretBytes).update(signedContent).digest("base64");

    // svix-signature contains one or more space-separated signatures, e.g. "v1,<base64> v1,<base64>"
    const providedSigs = sigStr.split(" ").map((s) => s.split(",")[1]).filter(Boolean);
    const expectedBuf = Buffer.from(expectedSig, "base64");
    const isValid = providedSigs.some((sig) => {
      const providedBuf = Buffer.from(sig, "base64");
      return providedBuf.length === expectedBuf.length && timingSafeEqual(providedBuf, expectedBuf);
    });

    if (!isValid) {
      logger.error("Resend webhook signature mismatch — request rejected");
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    let event: { type?: string; data?: Record<string, unknown> };
    try {
      event = JSON.parse(rawBody.toString("utf-8")) as typeof event;
    } catch {
      res.status(400).json({ error: "Invalid JSON" });
      return;
    }

    const eventData = {
      type: event.type,
      emailId: event.data?.email_id,
      to: event.data?.to,
      from: event.data?.from,
      subject: event.data?.subject,
    };

    if (event.type === "email.bounced" || event.type === "email.complained") {
      // Important signals: a partner's email address is no longer receiving
      // lead notifications from the widget. Persisted in email_events so the admin
      // can see them over time instead of having to check the server logs.
      logger.warn(eventData, `Resend: ${event.type}`);
    } else {
      logger.info(eventData, `Resend: ${event.type ?? "evento sconosciuto"}`);
    }

    try {
      await db.insert(emailEventsTable).values({
        type: event.type || "sconosciuto",
        emailId: typeof event.data?.email_id === "string" ? event.data.email_id : null,
        to: Array.isArray(event.data?.to) ? (event.data.to as string[]) : (event.data?.to ? [String(event.data.to)] : null),
        from: typeof event.data?.from === "string" ? event.data.from : null,
        subject: typeof event.data?.subject === "string" ? event.data.subject : null,
        payload: event.data ?? {},
      });
    } catch (err) {
      logger.error({ err }, "Failed to persist Resend webhook event");
    }

    // EMAIL-2: someone who marks a PrevAI email as spam never gets another
    // campaign (Gmail/Yahoo bulk-sender rules). Account emails still go out.
    if (event.type === "email.complained") {
      const addresses = (Array.isArray(event.data?.to) ? event.data.to : [event.data?.to]).filter((a): a is string => typeof a === "string");
      try {
        const { unsubscribeEmails } = await import("./campaigns/service.js");
        await unsubscribeEmails(addresses, "complaint");
      } catch (err) {
        logger.error({ err }, "Failed to unsubscribe after a spam complaint");
      }
    }

    res.status(200).json({ received: true });
  }
);
// ─────────────────────────────────────────────────────────────────────────────

// CORS: calls to /api/public/* (the widget embedded on third-party sites) must
// stay open to ANY origin, including ones never seen before — this is
// traffic from visitors on client (contractor) sites, not ours.
// The rest of the API stays restricted to trustedOrigins.
// NOTE: these used to be two separate `app.use(cors(...))` calls; the first
// (path-scoped to /api/public) set the permissive headers but didn't stop
// the chain, so the request still fell through to the second global
// middleware, which for an untrusted origin called
// `callback(new Error(...))` — an unhandled error that propagated as a
// generic 500 instead of a normal browser-side CORS block. Result:
// every real widget call from a client site failed with a 500.
// Unified into a single middleware with an options-delegate to eliminate
// the double pass.
const trustedOrigins = new Set(getTrustedOrigins());
app.use(
  cors((req, callback) => {
    if (req.path.startsWith("/api/public")) {
      callback(null, { origin: true, credentials: false });
      return;
    }
    const origin = req.headers.origin;
    // Any-port localhost is a dev convenience only: in production it would let a
    // page served by some local program on the user's machine call the API with
    // their cookies.
    const devLocalhost = process.env.NODE_ENV !== "production" && !!origin && /^https?:\/\/localhost(:\d+)?$/.test(origin);
    // L'app del telefono: già risposta da nativeAppCors (senza credenziali).
    if (isNativeAppOrigin(origin)) {
      callback(null, { origin: false });
      return;
    }
    if (!origin || trustedOrigins.has(origin) || devLocalhost) {
      callback(null, { origin: true, credentials: true });
    } else {
      callback(null, { origin: false, credentials: true });
    }
  })
);
app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ extended: true }));

// SYNC-1: una scrittura con Idempotency-Key viene eseguita una volta sola (lib/idempotency.ts).
app.use("/api", idempotency());
app.use("/api", malformedIds());
app.use("/api", router);

app.use(async (err: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    const messages: Record<string, string> = {
      LIMIT_FILE_SIZE: "File too large: maximum 5MB per image.",
      LIMIT_FILE_COUNT: "Too many files: you can attach at most 3 images.",
      LIMIT_UNEXPECTED_FILE: "Unexpected file field.",
    };
    res.status(400).json({ error: messages[err.code] ?? `Upload error: ${err.message}` });
    return;
  }
  if (err instanceof Error && err.message.startsWith("Unsupported image type")) {
    res.status(400).json({ error: err.message });
    return;
  }
  logger.error(err, "Unhandled error");
  // Phase 69: every 500 reaches error tracking with the request (no body,
  // no cookies) and the actor; awaited so the function cannot end first.
  const actorUserId = res.locals.actorUserId as string | undefined;
  await captureException(err, {
    mechanism: "express",
    handled: false,
    request: requestContext(req),
    user: actorUserId ? { id: actorUserId } : undefined,
    tags: { route: `${req.method} ${req.route?.path ?? req.path}` },
  });
  await flush(1500);
  res.status(500).json({ error: "Internal server error" });
});

export default app;
