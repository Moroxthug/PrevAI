import { Router, type Response } from "express";
import { z } from "zod";
import { db, quotesTable, quoteVariantsTable, businessProfilesTable, priceCatalogItemsTable, leadsTable, leadEventsTable, incentivesCatalogTable, normalizeProvince, regioneDiProvincia, readQuoteClientData, quoteTaxLines } from "@workspace/db";
import { and, eq, or, isNull } from "drizzle-orm";
import { inferInterventionCategories, matchIncentivesForQuote } from "../incentives/matching.js";
import { ensureDefaultIncentives } from "../incentives/seed.js";
import { generateQuote, EngineError, type EngineQuote } from "../quotes/engine/index.js";
import { generateNumeroPreventivo } from "../lib/quoteNumber.js";
import { logger } from "../lib/logger.js";
import type { QuoteClientData, QuoteDiscount } from "@workspace/db";
import { sendWidgetLeadNotification, sendWidgetClientConfirmationEmail } from "../lib/email.js";
import { ipRateLimiter, widgetKeySoftLimiter } from "../lib/rateLimit.js";
import { aiBudgetExceeded } from "../lib/aiBudget.js";
import { raiseAutomation } from "../lib/automation.js";
import { linkQuoteToClient } from "../lib/clients.js";
import { FOLLOWUP_CADENCE_DAYS } from "../lib/leadMessaging.js";
import { quoteProvenance } from "../quotes/pdf.js";
import { noteQuoteViewed } from "../quotes/viewed.js";
import { resolvePublicQuoteRef } from "../quotes/publicLink.js";
import { portalLinkForClient } from "../portal/service.js";
import { createNotification } from "../lib/notifications.js";
import { saveAiOriginal, recordQuotePrices } from "../quotes/priceCapture.js";
import { fmtEurCents } from "@workspace/config";

const router = Router();

const MAX_RAW_INPUT_LENGTH = 6000;

// /api/public/* is open to any origin (widget visitors on customer sites), so
// it's rate-limited per source IP (hard) and per tenant API key (soft, SEC-2:
// past it the request is saved without calling the AI, see widgetKeySoftLimiter).
const configLimiter = ipRateLimiter({
  name: "public-quotes.configLimiter",
  windowMs: 60 * 1000,
  max: 60,
  message: "Too many requests. Try again shortly.",
});

const quoteIpLimiter = ipRateLimiter({
  name: "public-quotes.quoteIpLimiter",
  windowMs: 60 * 60 * 1000,
  max: 20,
  message: "Too many quote requests from this IP address. Try again later.",
});

const quoteApiKeyLimiter = widgetKeySoftLimiter({
  name: "public-quotes.quoteApiKeyLimiter",
  windowMs: 60 * 60 * 1000,
  max: 60,
  message: "Hourly quote limit reached for this account. Try again later.",
});

// Phase 67: every page view hits two of these endpoints (quote, incentives), so 30/min was ten views a minute per IP — an office or
// a family behind one router tripped it, and the page renders a 429 as
// "Quote not available".
const quoteViewLimiter = ipRateLimiter({
  name: "public-quotes.quoteViewLimiter",
  windowMs: 60 * 1000,
  max: 120,
  message: "Too many requests. Try again shortly.",
});

const quoteAcceptLimiter = ipRateLimiter({
  name: "public-quotes.quoteAcceptLimiter",
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: "Too many acceptance attempts from this IP address. Try again later.",
});

const MAX_ACCEPTED_NAME_LENGTH = 120;

// Public projection of the quote: always excludes userId, Stripe billing
// data, and internal AI metadata (costs/tokens) — this endpoint is not
// authenticated, the only "secret" is the quote's UUID itself.
function toPublicVariant(v: typeof quoteVariantsTable.$inferSelect, _province: string | null = null) {
  return {
    id: v.id,
    label: v.label,
    description: v.description,
    recommended: v.recommended ?? false,
    position: v.position,
    capitoli: v.capitoli,
    sconto: v.sconto,
    condizioniPagamento: v.condizioniPagamento,
    subtotale: v.subtotale,
    ivaPercentuale: v.ivaPercentuale,
    ivaValore: v.ivaValore,
    taxLines: quoteTaxLines((v.sconto as QuoteDiscount | null)?.importoScontato ?? Number(v.subtotale), Number(v.ivaPercentuale), Number(v.ivaValore)),
    totale: v.totale,
  };
}

function toPublicQuote(quote: typeof quotesTable.$inferSelect, variants?: (typeof quoteVariantsTable.$inferSelect)[]) {
  // Phase 71: the public page shows the same statutory tax split as the PDF.
  const province = normalizeProvince(quote.province) ?? normalizeProvince((quote.clientData as QuoteClientData | null)?.province) ?? null;
  return {
    id: quote.id,
    numeroPreventivoData: quote.numeroPreventivoData,
    version: quote.version,
    titoloPreventivoRiga1: quote.titoloPreventivoRiga1,
    titoloPreventivoRiga2: quote.titoloPreventivoRiga2,
    descrizioneGenerale: quote.descrizioneGenerale,
    clientData: quote.clientData,
    companySnapshot: quote.companySnapshot,
    capitoli: quote.capitoli,
    sconto: quote.sconto,
    condizioniPagamento: quote.condizioniPagamento,
    exclusions: Array.isArray(quote.exclusions) ? quote.exclusions : [],
    subtotale: quote.subtotale,
    ivaPercentuale: quote.ivaPercentuale,
    ivaValore: quote.ivaValore,
    taxLines: quoteTaxLines((quote.sconto as QuoteDiscount | null)?.importoScontato ?? Number(quote.subtotale), Number(quote.ivaPercentuale), Number(quote.ivaValore)),
    province,
    totale: quote.totale,
    note: quote.note,
    pdfUrl: quote.pdfUrl,
    status: quote.status,
    acceptedAt: quote.acceptedAt,
    declinedAt: quote.declinedAt ?? null,
    acceptedByName: quote.acceptedByName,
    acceptedVariantId: quote.acceptedVariantId ?? null,
    // V2-6 — AI Act art. 50: la pagina pubblica dichiara la provenienza IA come il PDF.
    aiGenerated: quoteProvenance(quote) === "ai",
    variants: variants?.map((v) => toPublicVariant(v, province)) ?? [],
  };
}

type WidgetClientData = { nome: string; email?: string; phone?: string; indirizzo?: string; city?: string; postalCode?: string; province?: string };

// Phase 9: the widget submission is a lead first — record consent and
// schedule the first follow-up here so a quote that's never accepted
// still gets a nurture sequence instead of going cold silently.
async function recordWidgetLead(userId: string, quote: typeof quotesTable.$inferSelect, client: QuoteClientData, notificationBody: string): Promise<void> {
  try {
    const [lead] = await db
      .insert(leadsTable)
      .values({
        userId,
        clientId: quote.clientId,
        quoteId: quote.id,
        name: client.nome,
        email: client.email || null,
        phone: client.phone || null,
        preferredChannel: "email",
        source: "widget",
        status: "new",
        consentSource: "widget_form",
        nextFollowUpAt: new Date(Date.now() + FOLLOWUP_CADENCE_DAYS[0]! * 86_400_000),
      })
      .returning();
    await db.insert(leadEventsTable).values({ leadId: lead!.id, userId, type: "created", payload: { source: "widget", quoteId: quote.id } });
    await db.insert(leadEventsTable).values({ leadId: lead!.id, userId, type: "consent_recorded", payload: { consentSource: "widget_form" } });
    // APP-2: bell + phone. Before answering the widget: a serverless function may stop once it has answered.
    await createNotification({
      userId,
      type: "lead_new",
      title: `Nuova richiesta dal sito: ${client.nome || "senza nome"}`,
      body: notificationBody,
      link: `/dashboard/quotes/${quote.id}`,
      entityType: "lead",
      entityId: lead!.id,
    });
  } catch (leadErr) {
    logger.error({ err: leadErr, quoteId: quote.id }, "Failed to record widget lead (non-fatal)");
  }
}

/** SEC-2: the request without the AI — an empty draft quote plus the lead, so nothing the visitor wrote is lost. */
async function saveWidgetRequestWithoutEstimate(profile: typeof businessProfilesTable.$inferSelect, rawInput: string, clientData: WidgetClientData | undefined): Promise<boolean> {
  try {
    const client: QuoteClientData = {
      nome: clientData?.nome || "Lead Widget",
      indirizzo: clientData?.indirizzo || "",
      email: clientData?.email,
      phone: clientData?.phone,
      city: clientData?.city,
      postalCode: clientData?.postalCode,
      province: clientData?.province,
    };
    const [quote] = await db
      .insert(quotesTable)
      .values({
        userId: profile.userId,
        rawInput,
        clientData: client,
        companySnapshot: {
          companyName: profile.companyName,
          vatNumber: profile.vatNumber ?? undefined,
          address: profile.address ?? undefined,
          phone: profile.phone ?? undefined,
          email: profile.email ?? undefined,
          logoUrl: profile.logoUrl ?? undefined,
        },
        descrizioneGenerale: "",
        items: [],
        capitoli: [],
        sconto: null,
        condizioniPagamento: [],
        titoloPreventivoRiga1: "Analisi Economica e Computo Metrico Prezzato",
        titoloPreventivoRiga2: "",
        numeroPreventivoData: await generateNumeroPreventivo(profile.userId),
        subtotale: "0.00",
        ivaPercentuale: "0.000",
        ivaValore: "0.00",
        totale: "0.00",
        note: "Richiesta arrivata dal sito senza stima automatica (limite dell'IA raggiunto): il preventivo va preparato a mano.",
        status: "draft",
        source: "widget",
      })
      .returning();
    await linkQuoteToClient(quote!, profile.province);
    await recordWidgetLead(profile.userId, quote!, client, "Arrivata senza stima automatica (limite dell'IA raggiunto): la descrizione è nel preventivo in bozza.");
    return true;
  } catch (err) {
    logger.error({ err, userId: profile.userId }, "Failed to save widget request without estimate");
    return false;
  }
}

// GET /api/public/config (authenticated with x-api-key or apiKey query param)
router.get("/public/config", configLimiter, async (req, res) => {
  try {
    const apiKeyHeader = req.headers["x-api-key"] || req.query.apiKey;
    if (!apiKeyHeader) {
      res.status(401).json({ error: "Missing API key. Provide the x-api-key header or the apiKey query parameter." });
      return;
    }

    const apiKey = String(apiKeyHeader);

    const [profile] = await db
      .select()
      .from(businessProfilesTable)
      .where(eq(businessProfilesTable.apiKey, apiKey));

    if (!profile) {
      res.status(403).json({ error: "Invalid or inactive API key." });
      return;
    }

    // Load the price catalog to determine the supported categories
    const catalogItems = await db
      .select()
      .from(priceCatalogItemsTable)
      .where(eq(priceCatalogItemsTable.userId, profile.userId));

    const categoriesSet = new Set<string>();
    for (const item of catalogItems) {
      if (item.categoria) {
        categoriesSet.add(item.categoria.trim());
      }
    }

    res.json({
      success: true,
      companyName: profile.companyName,
      logoUrl: profile.logoUrl,
      email: profile.email,
      phone: profile.phone,
      address: profile.address,
      supportedCategories: Array.from(categoriesSet),
    });
  } catch (err) {
    logger.error({ err }, "Error fetching public widget config");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/public/quotes (authenticated with x-api-key)
router.post("/public/quotes", quoteIpLimiter, quoteApiKeyLimiter, async (req, res) => {
  try {
    const apiKeyHeader = req.headers["x-api-key"] || req.query.apiKey;
    if (!apiKeyHeader) {
      res.status(401).json({ error: "Missing API key. Provide the x-api-key header or the apiKey query parameter." });
      return;
    }

    const apiKey = String(apiKeyHeader);

    // Find the business profile matching the API key
    const [profile] = await db
      .select()
      .from(businessProfilesTable)
      .where(eq(businessProfilesTable.apiKey, apiKey));

    if (!profile) {
      res.status(403).json({ error: "Invalid or inactive API key." });
      return;
    }

    const userId = profile.userId;

    const { rawInput, clientData, misure } = req.body as {
      rawInput?: string;
      clientData?: { nome: string; email?: string; phone?: string; indirizzo?: string; city?: string; postalCode?: string; province?: string };
      misure?: Record<string, string | number>;
    };

    if (!rawInput || !rawInput.trim()) {
      res.status(400).json({ error: "The rawInput parameter is required." });
      return;
    }
    if (rawInput.length > MAX_RAW_INPUT_LENGTH) {
      res.status(400).json({ error: `Description too long (maximum ${MAX_RAW_INPUT_LENGTH} characters).` });
      return;
    }

    // SEC-2: past this key's hourly AI budget, or the company's monthly AI cap,
    // the request is still a lead — saved without an estimate and notified. The
    // non-2xx answer makes the widget show its own local estimate, so a stranger
    // holding the public key can't switch off a company's contact form.
    const degraded = (res.locals.aiDegraded as string | undefined) ?? ((await aiBudgetExceeded(userId)) ? "monthly_cap" : undefined);
    if (degraded) {
      const saved = await saveWidgetRequestWithoutEstimate(profile, rawInput, clientData);
      logger.warn({ userId, reason: degraded, saved }, "Widget request saved without an AI estimate");
      res.status(429).json({ error: "Stima automatica non disponibile ora: la richiesta è stata inviata all'impresa.", code: "AI_DEGRADED", leadSaved: saved });
      return;
    }

    // MOTORE-1: la stima del widget esce dallo stesso motore del sito, con il listino e lo storico
    // dell'impresa. Chi scrive è un possibile cliente: i prezzi e gli sconti che chiede non contano.
    let draft: EngineQuote;
    try {
      draft = await generateQuote({
        userId, channel: "widget", rawInput, misure, log: logger,
        client: clientData ? { nome: clientData.nome ?? "", indirizzo: clientData.indirizzo ?? "", city: clientData.city, postalCode: clientData.postalCode, province: clientData.province } : null,
      });
    } catch (err) {
      if (!(err instanceof EngineError)) throw err;
      res.status(422).json({ error: "The AI could not structure the quote. Try again with a different description.", code: err.code });
      return;
    }
    const { capitoli, subtotale, ivaPercentuale, ivaValore, totale } = draft;

    const resolvedClientData: QuoteClientData = {
      nome: clientData?.nome || "Lead Widget",
      indirizzo: clientData?.indirizzo || "",
      email: clientData?.email,
      phone: clientData?.phone,
      city: clientData?.city,
      postalCode: clientData?.postalCode,
      province: clientData?.province,
    };

    // Generate the quote number
    const numeroPreventivoData = await generateNumeroPreventivo(userId);

    // Insert the quote (implicitly capturing the CRM lead)
    const [quote] = await db
      .insert(quotesTable)
      .values({
        userId,
        rawInput,
        clientData: resolvedClientData,
        companySnapshot: {
          companyName: profile.companyName,
          vatNumber: profile.vatNumber ?? undefined,
          address: profile.address ?? undefined,
          phone: profile.phone ?? undefined,
          email: profile.email ?? undefined,
          logoUrl: profile.logoUrl ?? undefined,
        },
        descrizioneGenerale: draft.descrizioneGenerale,
        items: [],
        capitoli,
        sconto: null,
        condizioniPagamento: draft.condizioniPagamento,
        titoloPreventivoRiga1: draft.titoloRiga1,
        titoloPreventivoRiga2: draft.titoloRiga2,
        numeroPreventivoData,
        subtotale: subtotale.toFixed(2),
        ivaPercentuale: ivaPercentuale.toFixed(3),
        ivaValore: ivaValore.toFixed(2),
        totale: totale.toFixed(2),
        note: draft.note,
        status: "draft",
        source: "widget", // Flag that it came from the widget
        promptTokens: draft.usage.promptTokens,
        completionTokens: draft.usage.completionTokens,
        totalTokens: draft.usage.totalTokens,
        modelUsed: draft.usage.model,
        apiCost: draft.usage.apiCost.toFixed(6),
      })
      .returning();

    await linkQuoteToClient(quote!, profile.province);
    // DATI-1: la stima del widget, prima che l’impresa la riveda. MOTORE-1: con la fonte di ogni prezzo.
    await saveAiOriginal({ quoteId: quote!.id, userId, kind: "ia", channel: "widget", model: draft.usage.model, context: draft.context, capitoli: draft.original });

    await recordWidgetLead(userId, quote!, resolvedClientData, `Stima ${fmtEurCents(Math.round(totale * 100))}. Il preventivo in bozza è pronto da rivedere.`);

    // Return the range estimate for the widget
    res.status(201).json({
      success: true,
      quoteId: quote.id,
      totale,
      prezzoMinimo: Math.round(totale * 0.9 * 100) / 100,
      prezzoMassimo: Math.round(totale * 1.25 * 100) / 100,
      descrizioneGenerale: quote.descrizioneGenerale,
    });

    // Send an async lead-notification email to the contractor
    const contractorEmail = profile.email || "notifiche@prevai.it";
    if (contractorEmail) {
      sendWidgetLeadNotification({
        toEmail: contractorEmail,
        companyName: profile.companyName,
        clientName: resolvedClientData.nome,
        clientEmail: resolvedClientData.email || "No email provided",
        clientPhone: resolvedClientData.phone || "No phone provided",
        rawInput: rawInput || "",
        totale: totale.toFixed(2),
        prezzoMinimo: (totale * 0.9).toFixed(2),
        prezzoMassimo: (totale * 1.25).toFixed(2),
      }).catch(emailErr => {
        logger.error({ err: emailErr }, "Failed to send lead email notification asynchronously");
      });
    }

    // Send an async confirmation email to the end client, if they provided an address
    const clientEmail = resolvedClientData.email;
    if (clientEmail && clientEmail.includes("@")) {
      sendWidgetClientConfirmationEmail({
        toEmail: clientEmail,
        userId,
        clientName: resolvedClientData.nome,
        companyName: profile.companyName,
        companyPhone: profile.phone ?? null,
        companyEmail: profile.email ?? null,
        prezzoMinimo: (totale * 0.9).toFixed(2),
        prezzoMassimo: (totale * 1.25).toFixed(2),
        companyLogoUrl: profile.logoUrl ?? null,
      }).catch(emailErr => {
        logger.error({ err: emailErr }, "Failed to send client confirmation email asynchronously");
      });
    }
  } catch (err) {
    logger.error({ err }, "Error creating public widget quote");
    res.status(500).json({ error: "Internal server error" });
  }
});

/**
 * SEC-4: `:id` is the link the customer got — `<quote id>.<signature>`, or
 * the bare UUID of a link sent before SEC-4 (quotes/publicLink.ts). Answers
 * 404 / 410 itself and returns null when the link doesn't open anything.
 */
async function quoteIdFromLink(ref: string, res: Response): Promise<string | null> {
  const r = await resolvePublicQuoteRef(ref);
  if (r.ok) return r.quoteId;
  if (r.reason === "expired") res.status(410).json({ error: "Il link è scaduto: chiedi all'impresa di mandartene uno nuovo.", code: "LINK_EXPIRED" });
  else res.status(404).json({ error: "Preventivo non trovato." });
  return null;
}

// GET /api/public/quotes/:id — read-only public view, used by the page the
// end client opens to review and accept the quote. No login: the signed link
// is the access token (revocable, with an expiry — SEC-4).
router.get("/public/quotes/:id", quoteViewLimiter, async (req, res) => {
  try {
    const id = await quoteIdFromLink(req.params.id as string, res);
    if (!id) return;

    const [quote] = await db
      .select()
      .from(quotesTable)
      .where(eq(quotesTable.id, id));

    // "draft" or "pending_payment" quotes have not yet been unlocked by the
    // owner: don't expose them publicly, not even read-only.
    if (!quote || (quote.status !== "unlocked" && quote.status !== "accepted")) {
      res.status(404).json({ error: "Preventivo non trovato." });
      return;
    }

    const variants = await db
      .select()
      .from(quoteVariantsTable)
      .where(eq(quoteVariantsTable.quoteId, id))
      .orderBy(quoteVariantsTable.position);

    // APP-2: the first time the client opens it, the company hears about it (bell + phone).
    await noteQuoteViewed(req, quote);

    // CLI-1: "vedi tutto" — il portale del cliente, quando il preventivo è legato a un cliente con email.
    const portalUrl = await portalLinkForClient(quote.clientId);
    res.json({ success: true, quote: toPublicQuote(quote, variants), portalUrl });
  } catch (err) {
    logger.error({ err }, "Error fetching public quote view");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/public/quotes/:id/accept — the end client confirms their name
// and accepts the quote. We record timestamp + IP as a minimal acceptance
// trail (this is not a qualified electronic signature, but it makes consent
// reasonably verifiable and non-repudiable).
router.post("/public/quotes/:id/accept", quoteAcceptLimiter, async (req, res) => {
  try {
    const id = await quoteIdFromLink(req.params.id as string, res);
    if (!id) return;
    const { nomeConferma, variantId } = req.body as { nomeConferma?: string; variantId?: string };

    const trimmedName = (nomeConferma || "").trim();
    if (!trimmedName) {
      res.status(400).json({ error: "Inserisci nome e cognome per confermare l'accettazione." });
      return;
    }
    if (trimmedName.length > MAX_ACCEPTED_NAME_LENGTH) {
      res.status(400).json({ error: "Nome troppo lungo." });
      return;
    }

    const [quote] = await db
      .select()
      .from(quotesTable)
      .where(eq(quotesTable.id, id));

    if (!quote || (quote.status !== "unlocked" && quote.status !== "accepted")) {
      res.status(404).json({ error: "Preventivo non trovato." });
      return;
    }

    const variants = await db
      .select()
      .from(quoteVariantsTable)
      .where(eq(quoteVariantsTable.quoteId, id))
      .orderBy(quoteVariantsTable.position);

    if (quote.status === "accepted") {
      // Idempotent: if already accepted, simply return the current state
      // instead of overwriting who/when accepted it.
      res.json({ success: true, quote: toPublicQuote(quote, variants) });
      return;
    }

    // When the quote has Good/Better/Best variants, the client must pick one
    // and its pricing is copied onto the parent quote row before status flips
    // to "accepted" — so every downstream consumer (PDF, contract auto-draft,
    // invoicing) keeps reading quotesTable.items/capitoli/totale unchanged,
    // with zero awareness that variants exist.
    let variantUpdates: Partial<typeof quote> = {};
    let acceptedVariantId: string | null = null;
    if (variants.length > 0) {
      const chosen = variants.find(v => v.id === variantId) ?? (variants.length === 1 ? variants[0] : undefined);
      if (!chosen) {
        res.status(400).json({ error: "Scegli una delle opzioni prima di accettare." });
        return;
      }
      acceptedVariantId = chosen.id;
      variantUpdates = {
        items: chosen.items,
        capitoli: chosen.capitoli,
        sconto: chosen.sconto,
        condizioniPagamento: chosen.condizioniPagamento,
        subtotale: chosen.subtotale,
        ivaPercentuale: chosen.ivaPercentuale,
        ivaValore: chosen.ivaValore,
        totale: chosen.totale,
      };
    }

    const [updated] = await db
      .update(quotesTable)
      .set({
        ...variantUpdates,
        status: "accepted",
        acceptedAt: new Date(),
        acceptedByName: trimmedName,
        acceptedIp: req.ip || null,
        acceptedVariantId,
      })
      .where(eq(quotesTable.id, id))
      .returning();

    // Side effects (notify the company, later: draft the contract) run through
    // the automation runner so a failure never breaks the customer's flow.
    await raiseAutomation({
      event: "quote.accepted",
      userId: updated.userId,
      entityType: "quote",
      entityId: updated.id,
      payload: { acceptedByName: trimmedName },
    });
    await recordQuotePrices(updated.id);

    res.json({ success: true, quote: toPublicQuote(updated, variants) });
  } catch (err) {
    logger.error({ err }, "Error accepting public quote");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/public/quotes/:id/decline: il cliente dice di no (POCKET-2, QuoteAI Phase 125). Registra quando e il
// motivo facoltativo, ferma i promemoria e avvisa l'impresa. Idempotente; un preventivo accettato non si può
// rifiutare. Inviarlo di nuovo azzera il rifiuto.
const MAX_DECLINE_REASON_LENGTH = 500;
router.post("/public/quotes/:id/decline", quoteAcceptLimiter, async (req, res) => {
  try {
    const id = await quoteIdFromLink(req.params.id as string, res);
    if (!id) return;
    const parsed = z.object({ reason: z.string().max(MAX_DECLINE_REASON_LENGTH).optional() }).safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Il motivo è troppo lungo." });
      return;
    }
    const [quote] = await db.select().from(quotesTable).where(eq(quotesTable.id, id));
    if (!quote || (quote.status !== "unlocked" && quote.status !== "accepted")) {
      res.status(404).json({ error: "Preventivo non trovato." });
      return;
    }
    if (quote.status === "accepted") {
      res.status(409).json({ error: "Questo preventivo è già stato accettato." });
      return;
    }
    const variants = await db.select().from(quoteVariantsTable).where(eq(quoteVariantsTable.quoteId, id)).orderBy(quoteVariantsTable.position);
    if (quote.declinedAt) {
      res.json({ success: true, quote: toPublicQuote(quote, variants) });
      return;
    }
    const reason = (parsed.data.reason ?? "").trim() || null;
    const [updated] = await db
      .update(quotesTable)
      .set({ declinedAt: new Date(), declinedReason: reason, nextFollowUpAt: null })
      .where(and(eq(quotesTable.id, id), isNull(quotesTable.declinedAt)))
      .returning();
    if (updated) {
      const client = readQuoteClientData(quote.clientData as QuoteClientData | null).nome?.trim() || "Il cliente";
      void createNotification({
        userId: quote.userId,
        type: "quote_declined",
        title: `${client} ha rifiutato il preventivo ${quote.numeroPreventivoData ?? ""}`.trim(),
        body: reason ?? "Nessun motivo indicato. Una telefonata spesso lo riapre.",
        link: `/dashboard/quotes/${quote.id}`,
        entityType: "quote",
        entityId: quote.id,
      }).catch(() => undefined);
      await recordQuotePrices(quote.id);
    }
    res.json({ success: true, quote: toPublicQuote(updated ?? quote, variants) });
  } catch (err) {
    logger.error({ err }, "Error declining public quote");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/public/quotes/:id/incentives — bonus e bandi che potrebbero
// applicarsi al lavoro e alla zona del preventivo (pagina pubblica /p/:id).
// Mai una garanzia di ammissibilità: il frontend mostra sempre il disclaimer.
// Regione dalla provincia del preventivo, comune dalla città del cliente.
router.get("/public/quotes/:id/incentives", quoteViewLimiter, async (req, res) => {
  try {
    const id = await quoteIdFromLink(req.params.id as string, res);
    if (!id) return;
    const [quote] = await db.select().from(quotesTable).where(eq(quotesTable.id, id));
    if (!quote || (quote.status !== "unlocked" && quote.status !== "accepted")) {
      res.status(404).json({ error: "Preventivo non trovato." });
      return;
    }

    await ensureDefaultIncentives();
    const catalog = await db
      .select()
      .from(incentivesCatalogTable)
      .where(or(isNull(incentivesCatalogTable.userId), eq(incentivesCatalogTable.userId, quote.userId)));

    const cd = readQuoteClientData(quote.clientData as QuoteClientData | null);
    const chapterText = (quote.capitoli ?? [])
      .map((c) => [c.titolo, ...(c.voci ?? []).map((v) => v.descrizione)].join(" "))
      .join(" ");
    const categories = inferInterventionCategories(`${quote.descrizioneGenerale ?? ""} ${quote.rawInput ?? ""} ${chapterText}`);
    const province = normalizeProvince(quote.province) ?? normalizeProvince(cd.province) ?? null;
    const regione = regioneDiProvincia(province) ?? cd.incentivesData?.regione ?? null;

    const matches = matchIncentivesForQuote(catalog, { regione, comune: cd.city ?? null, categories })
      .slice(0, 6)
      .map((item) => ({
        id: item.id,
        level: item.level,
        titolo: item.titolo,
        descrizione: item.descrizione,
        tipoAgevolazione: item.tipoAgevolazione,
        percentualeMassima: item.percentualeMassima,
        massimaleContributo: item.massimaleContributo,
        massimaleSpesa: item.massimaleSpesa,
        requisitiIseeMax: item.requisitiIseeMax,
        scadenza: item.scadenza,
        fonteUfficialeUrl: item.fonteUfficialeUrl,
        humanVerified: item.humanVerified,
      }));

    res.json({ incentives: matches });
  } catch (err) {
    logger.error({ err }, "Error matching public quote incentives");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
