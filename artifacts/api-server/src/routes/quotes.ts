import { ownLogoPath } from "../lib/logo.js";
import { Router } from "express";
import { requireAuth, getUserId, getUserName, getActorUserId } from "../middlewares/authMiddleware";
import { requirePermission } from "../middlewares/requirePermission.js";
import multer from "multer";
import { db, quotesTable, projectsTable, quoteAttachmentsTable, quoteVariantsTable, quoteVersionsTable, businessProfilesTable, quoteClientDataSchema, quoteCompanySnapshotSchema, paymentScheduleSchema, derivePaymentScheduleFromText, validatePaymentSchedule, paymentScheduleToText, normalizeProvince, quoteTaxLines, readQuoteClientData } from "@workspace/db";
import { resolveQuoteTaxRate } from "../lib/tax.js";
import { generateQuotePdfBuffer, generateCapitolatoPdfBuffer, pdfConMarchio } from "../quotes/pdf.js";
import { eq, desc, count, sum, sql, and, isNull, ne } from "drizzle-orm";
import { snapshotOf, startsNewVersion } from "../quotes/versions.js";
import {
  UpdateQuoteBody,
  GetQuoteParams,
  UpdateQuoteParams,
  DeleteQuoteParams,
  GenerateQuotePdfParams,
  RegenerateQuoteBody,
} from "@workspace/api-zod";
import { openai } from "@workspace/integrations-openai-ai-server";
import { CAPITOLATO_REWRITE_PROMPT, ENRICH_VOCI_PROMPT } from "../lib/generateQuoteFromText.js";
import {
  generateQuote, loadEngineContext, assembleComputo, withSources, engineErrorBody, EngineError,
  DEFAULT_PAYMENT_TERMS, type EngineQuote, type ComputoChapter,
} from "../quotes/engine/index.js";
import { fixTypos } from "../quotes/engine/typos.js";
import type { QuoteChapter, QuoteDiscount, QuoteCompanySnapshot, QuoteClientData, QuoteItem } from "@workspace/db";
import {
  parseComputoMetrico, isComputoMetrico,
  isTabularComputoMetrico, parseTabularComputoMetrico,
  isNumberedComputoMetrico, parseNumberedComputoMetrico,
} from "../lib/computeParser.js";
import { userRateLimiter } from "../lib/rateLimit.js";

// Shared across every AI-calling authenticated endpoint below (create,
// regenerate, upgrade-to-capitolato, suggest-item-description) so the cap is
// on total AI spend per user, not per endpoint — a runaway/compromised
// account can't just spread calls across routes to dodge the limit.
const aiCallLimiter = userRateLimiter({
  name: "quotes.aiCallLimiter",
  windowMs: 60 * 60 * 1000,
  max: 40,
  message: "You've reached the hourly limit for AI generations. Please try again later.",
});

import { ObjectStorageService } from "../lib/objectStorage.js";
import { generateNumeroPreventivo } from "../lib/quoteNumber.js";
import { linkQuoteToClient, ensureClientForQuote } from "../lib/clients.js";
import { tryTrialUnlock, sendQuoteByEmail, QuoteSendError, quoteQuotaExceeded } from "../quotes/send.js";
import { createManualQuote, type ManualQuoteInput } from "../quotes/manualCreate.js";
import { publicQuoteLink, revokePublicQuoteLink, ownedQuote } from "../quotes/publicLink.js";
import { writeAudit } from "../lib/notifications.js";
import { raiseAutomation } from "../lib/automation.js";
import { loadPriceReferences, priceCheckChapters, repriceChapters } from "../quotes/priceCheck.js";
import { loadQuotePriceSources } from "../quotes/priceSources.js";
import { z } from "zod";
import { rejectStale } from "../lib/versioning.js";
import { randomUUID } from "crypto";
import { recordAiUsage } from "../lib/usage.js";
import { requireAiBudget } from "../lib/aiBudget.js";
import { extractFromPdf, extractFromDocx, extractFromXlsx } from "../lib/extractDocument.js";
import { pianoPagante, QUOTE_DEFAULT_TITLE } from "@workspace/config";
import { avviaProvaSeServe } from "../quotes/trial.js";
import { saveAiOriginal, copyAiOriginal, renameAiOriginalLines, recordQuotePrices } from "../quotes/priceCapture.js";

const objectStorage = new ObjectStorageService();

/** DATI-1: «Dove si fa il lavoro?». Il comune resta come è scritto; il nome di un capoluogo dice la provincia da solo, altrimenti vale la sigla data. */
function readJobPlace(body: Record<string, unknown>): { jobCity: string | null; jobProvince: string | null } {
  const jobCity = typeof body.jobCity === "string" ? body.jobCity.replace(/\s+/g, " ").trim().slice(0, 80) || null : null;
  const jobProvince = (jobCity ? normalizeProvince(jobCity) : null) ?? normalizeProvince(typeof body.jobProvince === "string" ? body.jobProvince : null);
  return { jobCity, jobProvince };
}

const ALLOWED_IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const ALLOWED_DOC_MIMES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

const allAllowedMimes = [...ALLOWED_IMAGE_MIMES, ...ALLOWED_DOC_MIMES];

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 3 },
  fileFilter: (_req, file, cb) => {
    if (allAllowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${file.mimetype}. Use JPG, PNG, WEBP, HEIC, PDF, DOCX or XLSX.`));
    }
  },
});

const router = Router();

type QuoteRow = typeof quotesTable.$inferSelect;

type AttachmentRow = typeof quoteAttachmentsTable.$inferSelect;

type VariantRow = typeof quoteVariantsTable.$inferSelect;

function serializeQuoteVariant(v: VariantRow, _province: string | null = null) {
  return {
    id: v.id,
    quoteId: v.quoteId,
    label: v.label,
    description: v.description,
    recommended: v.recommended ?? false,
    position: v.position,
    items: Array.isArray(v.items) ? v.items : [],
    capitoli: Array.isArray(v.capitoli) ? v.capitoli : [],
    sconto: (v.sconto as QuoteDiscount | null) ?? null,
    condizioniPagamento: Array.isArray(v.condizioniPagamento) ? v.condizioniPagamento : [],
    subtotale: Number(v.subtotale),
    ivaPercentuale: Number(v.ivaPercentuale),
    ivaValore: Number(v.ivaValore),
    /** Righe IVA (IVA22/IVA10/IVA4/RC/SP/ESENTE); la somma coincide con ivaValore. */
    taxLines: quoteTaxLines(v.sconto && typeof (v.sconto as QuoteDiscount).importoScontato === "number" ? (v.sconto as QuoteDiscount).importoScontato : Number(v.subtotale), Number(v.ivaPercentuale), Number(v.ivaValore)),
    totale: Number(v.totale),
    createdAt: v.createdAt.toISOString(),
    updatedAt: v.updatedAt.toISOString(),
  };
}

export function serializeQuote(q: QuoteRow, attachments?: AttachmentRow[], variants?: VariantRow[]) {
  const tot = Number(q.totale);
  const clientData = readQuoteClientData(q.clientData as QuoteClientData | null);
  const province = normalizeProvince(q.province) ?? normalizeProvince(clientData.province) ?? null;
  const paymentSchedule = q.paymentSchedule ?? derivePaymentScheduleFromText(q.condizioniPagamento, tot);
  return {
    id: q.id,
    userId: q.userId,
    clientId: q.clientId ?? null,
    province,
    /** DATI-1: il comune del lavoro, solo se l'impresa l'ha scritto. */
    jobCity: q.jobCity ?? null,
    paymentSchedule,
    clientData,
    descrizioneGenerale: q.descrizioneGenerale,
    items: Array.isArray(q.items) ? q.items : [],
    capitoli: Array.isArray(q.capitoli) ? q.capitoli : [],
    sconto: (q.sconto as QuoteDiscount | null) ?? null,
    condizioniPagamento: Array.isArray(q.condizioniPagamento) ? q.condizioniPagamento : [],
    titoloPreventivoRiga1: q.titoloPreventivoRiga1 ?? null,
    titoloPreventivoRiga2: q.titoloPreventivoRiga2 ?? null,
    numeroPreventivoData: q.numeroPreventivoData ?? null,
    companySnapshot: (q.companySnapshot as QuoteCompanySnapshot | null) ?? null,
    subtotale: Number(q.subtotale),
    ivaPercentuale: Number(q.ivaPercentuale),
    ivaValore: Number(q.ivaValore),
    /** Righe IVA (IVA22/IVA10/IVA4/RC/SP/ESENTE); la somma coincide con ivaValore. */
    taxLines: quoteTaxLines((q.sconto as QuoteDiscount | null)?.importoScontato ?? Number(q.subtotale), Number(q.ivaPercentuale), Number(q.ivaValore)),
    /** Lingua dei documenti rivolti al cliente: sempre italiano. */
    documentLanguage: "it",
    totale: tot,
    prezzoMinimo: Math.round(tot * 0.9 * 100) / 100,
    prezzoMassimo: Math.round(tot * 1.25 * 100) / 100,
    note: q.note,
    status: q.status,
    acceptedByName: q.acceptedByName ?? null,
    acceptedAt: q.acceptedAt?.toISOString() ?? null,
    sentAt: q.sentAt?.toISOString() ?? null,
    /** POCKET-2: la versione che vede il cliente (2 dopo la modifica di un preventivo inviato); revisionOpen: modificato dopo l'ultimo invio. */
    version: q.version,
    revisionOpen: q.revisionOpen,
    firstViewedAt: q.firstViewedAt?.toISOString() ?? null,
    declinedAt: q.declinedAt?.toISOString() ?? null,
    declinedReason: q.declinedReason ?? null,
    exclusions: Array.isArray(q.exclusions) ? q.exclusions : [],
    pdfUrl: q.pdfUrl ?? null,
    rawInput: q.rawInput,
    pdfDownloadedAt: q.pdfDownloadedAt?.toISOString() ?? null,
    capitolatoPro: q.capitolatoPro ?? false,
    capitolatoPdfUrl: q.capitolatoPdfUrl ?? null,
    templateId: q.templateId ?? "standard",
    createdAt: q.createdAt.toISOString(),
    updatedAt: q.updatedAt.toISOString(),
    archivedAt: q.archivedAt?.toISOString() ?? null,
    acceptedVariantId: q.acceptedVariantId ?? null,
    variants: variants?.map((v) => serializeQuoteVariant(v, province)) ?? [],
    attachments: attachments?.map(a => ({
      id: a.id,
      fileName: a.fileName,
      mimeType: a.mimeType,
      fileUrl: a.fileUrl,
      fileSize: a.fileSize ? Number(a.fileSize) : null,
      createdAt: a.createdAt.toISOString(),
    })) ?? [],
  };
}

// GET /api/quotes/stats
router.get("/quotes/stats", requireAuth, async (req, res) => {
  try {
    const userId = getUserId(res);

    const thisMonthStart = new Date();
    thisMonthStart.setDate(1);
    thisMonthStart.setHours(0, 0, 0, 0);

    const [recentQuotes, statsResult, allForStats] = await Promise.all([
      db
        .select()
        .from(quotesTable)
        .where(eq(quotesTable.userId, userId))
        .orderBy(desc(quotesTable.createdAt))
        .limit(5),
      db
        .select({
          total: count(),
          totalRevenue: sum(quotesTable.totale),
        })
        .from(quotesTable)
        .where(eq(quotesTable.userId, userId)),
      db
        .select({ status: quotesTable.status, totale: quotesTable.totale, createdAt: quotesTable.createdAt })
        .from(quotesTable)
        .where(eq(quotesTable.userId, userId)),
    ]);

    // "unlocked" on the dashboard means "sent to the client" — an accepted
    // quote is still unlocked (Phase 66: accepted quotes vanished from the
    // unlocked count and revenue the moment the client said yes).
    const allStatusCounts = { draft: 0, unlocked: 0, pending_payment: 0, accepted: 0 };
    let thisMonth = 0;
    let unlockedRevenue = 0;
    for (const q of allForStats) {
      if (q.status in allStatusCounts) {
        allStatusCounts[q.status as keyof typeof allStatusCounts]++;
      }
      if (q.createdAt >= thisMonthStart) thisMonth++;
      if (q.status === "unlocked" || q.status === "accepted") unlockedRevenue += Number(q.totale ?? 0);
    }

    const total = Number(statsResult[0]?.total ?? 0);
    const avgValue = total > 0 ? Number(statsResult[0]?.totalRevenue ?? 0) / total : 0;

    res.json({
      total,
      draft: allStatusCounts.draft,
      unlocked: allStatusCounts.unlocked + allStatusCounts.accepted,
      accepted: allStatusCounts.accepted,
      pendingPayment: allStatusCounts.pending_payment,
      totalRevenue: Number(statsResult[0]?.totalRevenue ?? 0),
      unlockedRevenue,
      thisMonth,
      avgValue,
      recentQuotes: recentQuotes.map(q => serializeQuote(q)),
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching stats");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/quotes — summaries only (Phase 68). The list pages read a dozen
// scalar fields; shipping every quote's chapters, line items, raw input and
// company snapshot made a 500-quote account wait 1.7 s for 1.5 MB. Detail
// views fetch /api/quotes/:id. `lineItemCount` is computed in SQL so the
// JSON columns never leave Postgres.
router.get("/quotes", requireAuth, async (req, res) => {
  try {
    const userId = getUserId(res);
    const rows = await db
      .select({
        id: quotesTable.id,
        clientId: quotesTable.clientId,
        province: quotesTable.province,
        clientData: quotesTable.clientData,
        descrizioneGenerale: quotesTable.descrizioneGenerale,
        title: quotesTable.titoloPreventivoRiga1,
        // Italian quotes keep their lines inside chapters (capitoli[].voci),
        // not in `items` — count both, or every such quote reads "0 voci".
        lineItemCount: sql<number>`(
          case when jsonb_typeof(${quotesTable.items}) = 'array' then jsonb_array_length(${quotesTable.items}) else 0 end
          + coalesce((
              select sum(case when jsonb_typeof(c->'voci') = 'array' then jsonb_array_length(c->'voci') else 0 end)
              from jsonb_array_elements(case when jsonb_typeof(${quotesTable.capitoli}) = 'array' then ${quotesTable.capitoli} else '[]'::jsonb end) c
            ), 0)
        )::int`,
        subtotale: quotesTable.subtotale,
        ivaValore: quotesTable.ivaValore,
        totale: quotesTable.totale,
        status: quotesTable.status,
        acceptedAt: quotesTable.acceptedAt,
        sentAt: quotesTable.sentAt,
        firstViewedAt: quotesTable.firstViewedAt,
        declinedAt: quotesTable.declinedAt,
        declinedReason: quotesTable.declinedReason,
        number: quotesTable.numeroPreventivoData,
        pdfUrl: quotesTable.pdfUrl,
        capitolatoPro: quotesTable.capitolatoPro,
        templateId: quotesTable.templateId,
        createdAt: quotesTable.createdAt,
        updatedAt: quotesTable.updatedAt,
        archivedAt: quotesTable.archivedAt,
      })
      .from(quotesTable)
      .where(and(eq(quotesTable.userId, userId), isNull(quotesTable.archivedAt)))
      .orderBy(desc(quotesTable.createdAt));
    res.json(
      rows.map((q) => ({
        id: q.id,
        clientId: q.clientId ?? null,
        province: normalizeProvince(q.province) ?? normalizeProvince(readQuoteClientData(q.clientData as QuoteClientData | null).province) ?? null,
        clientData: readQuoteClientData(q.clientData as QuoteClientData | null),
        descrizioneGenerale: q.descrizioneGenerale,
        title: q.title ?? null,
        lineItemCount: q.lineItemCount,
        subtotale: Number(q.subtotale),
        ivaValore: Number(q.ivaValore),
        totale: Number(q.totale),
        status: q.status,
        acceptedAt: q.acceptedAt?.toISOString() ?? null,
        sentAt: q.sentAt?.toISOString() ?? null,
        firstViewedAt: q.firstViewedAt?.toISOString() ?? null,
        declinedAt: q.declinedAt?.toISOString() ?? null,
        declinedReason: q.declinedReason ?? null,
        numeroPreventivoData: q.number ?? null,
        pdfUrl: q.pdfUrl ?? null,
        capitolatoPro: q.capitolatoPro ?? false,
        templateId: q.templateId ?? "standard",
        createdAt: q.createdAt.toISOString(),
        updatedAt: q.updatedAt.toISOString(),
        archivedAt: q.archivedAt?.toISOString() ?? null,
      })),
    );
  } catch (err) {
    req.log.error({ err }, "Error fetching quotes");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/quotes  (multipart/form-data: rawInput, clientData?, companySnapshot?, images[])
router.post("/quotes", requireAuth, requirePermission("quotes", "edit"), aiCallLimiter, requireAiBudget, imageUpload.array("images", 3), async (req, res) => {
  try {
    const userId = getUserId(res);

    const [profile] = await db
      .select({
        subscriptionPlan: businessProfilesTable.subscriptionPlan,
        subscriptionStatus: businessProfilesTable.subscriptionStatus,
        trialStartedAt: businessProfilesTable.trialStartedAt,
        province: businessProfilesTable.province,
      })
      .from(businessProfilesTable)
      .where(eq(businessProfilesTable.userId, userId));

    // ── Quota enforcement (quotes/send.ts, shared with the assistant's draft_quote) ──
    const quotaMessage = await quoteQuotaExceeded(userId);
    if (quotaMessage) {
      res.status(429).json({ error: quotaMessage, code: "QUOTA_EXCEEDED" });
      return;
    }

    const rawInput = typeof req.body.rawInput === "string" ? req.body.rawInput.trim() : "";
    if (!rawInput) {
      res.status(400).json({ error: "rawInput is required" });
      return;
    }

    let misure: Record<string, string | number> | undefined;
    if (req.body.misure) {
      try {
        misure = typeof req.body.misure === "string" ? JSON.parse(req.body.misure) : req.body.misure;
      } catch (err) {
        req.log.warn({ err }, "Error parsing body.misure");
      }
    }

    const requestedTemplateId = typeof req.body.templateId === "string" ? req.body.templateId : "standard";
    const validTemplateIds = ["standard", "arosio", "mariagrazia"];
    const templateId = validTemplateIds.includes(requestedTemplateId) ? requestedTemplateId : "standard";

    const rawTargetTotal = req.body.targetTotalEur;
    const targetTotalEur: number | null =
      rawTargetTotal !== undefined && rawTargetTotal !== "" && !isNaN(Number(rawTargetTotal)) && Number(rawTargetTotal) > 0
        ? Number(rawTargetTotal)
        : null;

    let clientDataInput: QuoteClientData | undefined;
    if (req.body.clientData) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(req.body.clientData);
      } catch {
        res.status(400).json({ error: "clientData must be valid JSON" });
        return;
      }
      const result = quoteClientDataSchema.safeParse(parsed);
      if (!result.success) {
        res.status(400).json({ error: "Invalid clientData", details: result.error });
        return;
      }
      clientDataInput = result.data;
    }

    let companySnapshotInput: QuoteCompanySnapshot | undefined;
    if (req.body.companySnapshot) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(req.body.companySnapshot);
      } catch {
        res.status(400).json({ error: "companySnapshot must be valid JSON" });
        return;
      }
      const result = quoteCompanySnapshotSchema.safeParse(parsed);
      if (!result.success) {
        res.status(400).json({ error: "Invalid companySnapshot", details: result.error });
        return;
      }
      // SEC-3: the logo can only be this tenant's own upload.
      companySnapshotInput = { ...result.data, logoUrl: ownLogoPath(result.data.logoUrl, getUserId(res)) ?? undefined };
    }

    const uploadedFiles = (req.files as Express.Multer.File[]) ?? [];
    const imageFiles = uploadedFiles.filter(f => ALLOWED_IMAGE_MIMES.includes(f.mimetype));
    const docFiles = uploadedFiles.filter(f => ALLOWED_DOC_MIMES.includes(f.mimetype));

    const imageDataUrls = imageFiles.map(
      (f) => `data:${f.mimetype};base64,${f.buffer.toString("base64")}`
    );

    // Extract text from documents for AI context
    const docTexts: string[] = [];
    for (const f of docFiles) {
      let text = "";
      if (f.mimetype === "application/pdf") text = await extractFromPdf(f.buffer);
      else if (f.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") text = await extractFromDocx(f.buffer);
      else if (f.mimetype === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") text = await extractFromXlsx(f.buffer);
      if (text) docTexts.push(`--- File: ${f.originalname} ---\n${text}`);
    }

    // Build user message: inject client data and document text as context
    let userMessage = rawInput;
    if (clientDataInput?.nome) {
      userMessage = `Client data (do NOT regenerate, use these exact values):
- Name/Company Name: ${clientDataInput.nome}
- Address: ${clientDataInput.indirizzo || ""}${clientDataInput.businessNumber ? `\n- Codice fiscale: ${clientDataInput.businessNumber}` : ""}${clientDataInput.city ? `\n- City: ${clientDataInput.city}` : ""}${clientDataInput.postalCode ? ` CAP: ${clientDataInput.postalCode}` : ""}${clientDataInput.province ? ` (${clientDataInput.province})` : ""}

Job description: ${rawInput}`;
    }

    // Un computo dell'impresa (numerato, tabellare o scritto nel testo) non passa dal modello: le
    // voci sono le sue. Il numerato vince sul tabellare perché porta i prezzi veri del documento.
    // Un documento riconosciuto come computo ma con troppe poche voci va al modello come gli altri.
    const docJoined = docTexts.join("\n");
    const fullText = userMessage + "\n" + docJoined;
    const numberedData = docTexts.length > 0 && isNumberedComputoMetrico(docJoined) ? parseNumberedComputoMetrico(docJoined) : null;
    const numbered = numberedData && numberedData.totalVoci >= 3 ? numberedData : null;
    const tabularData = !numbered && docTexts.length > 0 && isTabularComputoMetrico(docJoined) ? parseTabularComputoMetrico(docJoined) : null;
    const tabular = tabularData && tabularData.totalVoci >= 5 ? tabularData : null;
    const structuredData = !numbered && !tabular && isComputoMetrico(fullText) ? parseComputoMetrico(fullText) : null;
    const structured = structuredData && structuredData.some((c) => c.voci.length > 0) ? structuredData : null;
    const usedAi = !numbered && !tabular && !structured;
    if (!usedAi) {
      req.log.info({ userId, computo: numbered ? "numbered" : tabular ? "tabular" : "structured", totalVoci: numbered?.totalVoci ?? tabular?.totalVoci, targetTotalEur }, "Computo metrico detected; bypassing AI.");
    }

    if (usedAi && docTexts.length > 0) {
      userMessage += `\n\n\nCONTENUTO ESTRATTO DAI DOCUMENTI ALLEGATI:
${docTexts.join("\n\n---\n\n")}

ISTRUZIONE OBBLIGATORIA SUI DOCUMENTI ALLEGATI:
L'utente ha allegato un documento con un computo metrico dettagliato. Ogni singola voce e ogni singolo elemento elencato nel documento deve diventare una riga distinta nel preventivo. NON riassumere, NON accorpare, NON omettere. Trasforma il documento 1:1 in voci di lavoro: prendi ogni elemento, mantieni descrizione, unità di misura, quantità e prezzo unitario, e inseriscilo come voce separata nel capitolo appropriato. Se necessario, crea PIÙ CAPITOLI per contenere tutte le voci. Non applicare sconti o modifiche ai prezzi unitari forniti nel documento.`;
    }

    const fetchedProfile = companySnapshotInput
      ? undefined
      : (await db.select().from(businessProfilesTable).where(eq(businessProfilesTable.userId, userId)))[0];

    const resolvedSnapshot: QuoteCompanySnapshot | null = companySnapshotInput
      ? {
          companyName: companySnapshotInput.companyName,
          vatNumber: companySnapshotInput.vatNumber ?? undefined,
          address: companySnapshotInput.address ?? undefined,
          phone: companySnapshotInput.phone ?? undefined,
          email: companySnapshotInput.email ?? undefined,
          logoUrl: companySnapshotInput.logoUrl ?? undefined,
        }
      : fetchedProfile
        ? {
            companyName: fetchedProfile.companyName,
            vatNumber: fetchedProfile.vatNumber ?? undefined,
            address: fetchedProfile.address ?? undefined,
            phone: fetchedProfile.phone ?? undefined,
            email: fetchedProfile.email ?? undefined,
            logoUrl: fetchedProfile.logoUrl ?? undefined,
          }
        : null;

    const hasImages = imageDataUrls.length > 0;
    const { jobCity, jobProvince } = readJobPlace(req.body as Record<string, unknown>);

    // MOTORE-1: voci, prezzi e totali escono dal motore (quotes/engine), lo stesso di WhatsApp,
    // assistente e widget. Qui restano solo la lettura della richiesta e il salvataggio.
    type Draft = Pick<EngineQuote, "titoloRiga1" | "titoloRiga2" | "cliente" | "descrizioneGenerale" | "capitoli" | "original" | "context" | "sconto" | "condizioniPagamento" | "subtotale" | "ivaPercentuale" | "ivaValore" | "totale" | "note"> & { usage: EngineQuote["usage"] | null };
    let draft: Draft;
    if (usedAi) {
      try {
        draft = await generateQuote({
          userId, channel: "web", rawInput, userMessage, documentText: docJoined || undefined, imageDataUrls, misure,
          client: clientDataInput ?? null, jobCity, jobProvince, templateId, targetTotalEur, log: req.log,
        });
      } catch (err) {
        if (!(err instanceof EngineError)) throw err;
        res.status(422).json(engineErrorBody(err.code, hasImages));
        return;
      }
    } else {
      const chapters: ComputoChapter[] = numbered
        ? numbered.sections.map((s) => ({
            lettera: s.lettera, titolo: s.titolo, osservazione: getChapterDescription(s.titolo),
            // Il prezzo scritto nel documento resta; dove manca si parte dalla stima fissa.
            voci: s.voci.map((v) => v.prezzoUnitario > 0
              ? { descrizione: v.descrizione, um: v.um, quantita: v.quantita, prezzoUnitario: v.prezzoUnitario, fromDocument: true }
              : { descrizione: v.descrizione, um: v.um, quantita: v.quantita, prezzoUnitario: estimatePriceForVoce(s.titolo, v.descrizione, v.um), fromDocument: false }),
          }))
        : tabular
          ? tabular.sections.map((s, idx) => ({
              lettera: String.fromCharCode(65 + idx), titolo: s.titolo, osservazione: getChapterDescription(s.titolo),
              voci: s.voci.map((v) => ({ descrizione: v.descrizione, um: v.um, quantita: v.quantita, prezzoUnitario: estimatePriceForVoce(v.categoria, v.descrizione, v.um), fromDocument: false })),
            }))
          : structured!.map((c) => ({
              lettera: c.lettera, titolo: c.titolo, osservazione: c.osservazione,
              voci: c.voci.map((v) => ({ descrizione: v.descrizione, um: v.um, quantita: v.quantita, prezzoUnitario: v.prezzoUnitario, fromDocument: true })),
            }));
      const engineContext = await loadEngineContext({ userId, client: clientDataInput ?? null, jobCity, jobProvince, requestText: fullText });
      const ivaPercentuale = resolveQuoteTaxRate(undefined, profile?.province);
      const computo = assembleComputo({ chapters, refs: engineContext.refs, targetTotalEur: structured ? null : targetTotalEur, ivaPercentuale, requestText: rawInput, misure });
      draft = {
        titoloRiga1: QUOTE_DEFAULT_TITLE,
        titoloRiga2: "",
        cliente: { nome: "", indirizzo: "" },
        descrizioneGenerale: numbered ? "Preventivo a voci generato dal listino prezzi caricato." : "Preventivo a voci generato dal documento caricato.",
        capitoli: computo.capitoli,
        original: computo.original,
        context: computo.context,
        sconto: null,
        condizioniPagamento: DEFAULT_PAYMENT_TERMS,
        subtotale: computo.totals.subtotale,
        ivaPercentuale,
        ivaValore: computo.totals.ivaValore,
        totale: computo.totals.totale,
        note: "Preventivo valido 30 giorni",
        usage: null,
      };
    }

    // Le descrizioni: i refusi nei computi scritti a mano (lì il modello non riscrive niente), lo
    // stile capitolato dove il documento o il modello di preventivo lo chiedono. I prezzi non cambiano.
    let capitoli: QuoteChapter[] = draft.capitoli;
    if (structured) capitoli = (await fixTypos(capitoli, userId)).capitoli;
    if (numbered || tabular || templateId === "arosio" || templateId === "mariagrazia") {
      capitoli = await enrichVociDescrizioni(capitoli, userId);
    }
    const { sconto, condizioniPagamento, subtotale, ivaPercentuale, ivaValore, totale } = draft;

    // Sanity check: reject empty/zero-value output before persisting a junk quote
    if (!capitoli.some((c) => c.voci.length > 0) || totale <= 0) {
      req.log.error({ computo: !usedAi, hasImages }, "Empty or invalid quote structure");
      res.status(422).json(engineErrorBody("AI_EMPTY_QUOTE", hasImages));
      return;
    }

    // Prefer structured clientData from request, fall back to AI-generated. Email and phone must
    // survive: they are part of the client's dedup key (without them a picked client was duplicated)
    // and the quote is sent to that email.
    const resolvedClientData: QuoteClientData = clientDataInput?.nome
      ? {
          nome: clientDataInput.nome,
          indirizzo: clientDataInput.indirizzo || "",
          businessNumber: clientDataInput.businessNumber,
          partitaIva: clientDataInput.partitaIva,
          city: clientDataInput.city,
          postalCode: clientDataInput.postalCode,
          province: clientDataInput.province,
          ...(clientDataInput.email ? { email: clientDataInput.email } : null),
          ...(clientDataInput.phone ? { phone: clientDataInput.phone } : null),
        }
      : draft.cliente;

    const [quote] = await db.transaction(async (tx) => {
      // Row lock the user's business profile record to prevent concurrent quote creation
      await tx.execute(sql`SELECT user_id FROM ${businessProfilesTable} WHERE user_id = ${userId} FOR UPDATE`);

      const numeroPreventivoData = await generateNumeroPreventivo(userId);

      return await tx
        .insert(quotesTable)
        .values({
          userId,
          rawInput,
          clientData: resolvedClientData,
          jobCity,
          ...(jobProvince ? { province: jobProvince } : null),
          companySnapshot: resolvedSnapshot,
          descrizioneGenerale: draft.descrizioneGenerale,
          items: [],
          capitoli,
          sconto,
          condizioniPagamento,
          capitolatoPro: !!(profile?.subscriptionStatus === "active" && pianoPagante(profile?.subscriptionPlan)),
          titoloPreventivoRiga1: draft.titoloRiga1,
          titoloPreventivoRiga2: draft.titoloRiga2,
          numeroPreventivoData,
          subtotale: subtotale.toFixed(2),
          ivaPercentuale: ivaPercentuale.toFixed(3),
          ivaValore: ivaValore.toFixed(2),
          totale: totale.toFixed(2),
          note: draft.note,
          promptTokens: draft.usage?.promptTokens ?? null,
          completionTokens: draft.usage?.completionTokens ?? null,
          totalTokens: draft.usage?.totalTokens ?? null,
          modelUsed: draft.usage?.model ?? null,
          apiCost: draft.usage ? draft.usage.apiCost.toFixed(6) : null,
        })
        .returning();
    });

    await linkQuoteToClient(quote!, profile?.province);

    // DATI-1: quello che il sistema ha proposto, prima che l'impresa lo tocchi. MOTORE-1: ogni voce
    // porta la fonte del suo prezzo (dettato, listino, storico, prezzario, documento, stima).
    await saveAiOriginal({
      quoteId: quote!.id,
      userId,
      kind: usedAi ? "ia" : tabular ? "stima" : "documento",
      channel: quote!.source ?? "web",
      model: draft.usage?.model ?? null,
      context: { ...draft.context, documents: docFiles.length, images: imageFiles.length, targetTotal: targetTotalEur !== null },
      capitoli: withSources(capitoli, draft.original),
    });

    // Save attachments to object storage + quote_attachments table
    const savedAttachments: typeof quoteAttachmentsTable.$inferInsert[] = [];
    const extMap: Record<string, string> = {
      "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
      "image/heic": "heic", "image/heif": "heif",
      "application/pdf": "pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    };
    for (const f of uploadedFiles) {
      const objectId = randomUUID();
      const ext = extMap[f.mimetype] ?? "bin";
      const subPath = `quote_attachments/${userId}/${quote.id}/${objectId}.${ext}`;
      const fileUrl = await objectStorage.uploadObjectBuffer({
        subPath,
        buffer: f.buffer,
        contentType: f.mimetype,
      });
      savedAttachments.push({
        quoteId: quote.id,
        userId,
        fileName: f.originalname,
        mimeType: f.mimetype,
        fileUrl,
        fileSize: String(f.size),
      });
    }
    if (savedAttachments.length > 0) {
      await db.insert(quoteAttachmentsTable).values(savedAttachments);
    }

    // Start trial on first quote creation (creates the profile row if onboarding was skipped)
    if (!profile?.trialStartedAt) await avviaProvaSeServe(db, userId);

    const attachments = savedAttachments.length > 0
      ? savedAttachments.map(a => ({ ...a, id: "", createdAt: new Date(), fileSize: a.fileSize ? String(a.fileSize) : null }))
      : undefined;

    res.status(201).json(serializeQuote(quote!, attachments));
  } catch (err) {
    req.log.error({ err }, "Error creating quote");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/quotes/:id
router.get("/quotes/:id", requireAuth, async (req, res) => {
  try {
    const userId = getUserId(res);
    const { id } = GetQuoteParams.parse(req.params);

    const [quote] = await db
      .select()
      .from(quotesTable)
      .where(eq(quotesTable.id, id));

    if (!quote) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    if (quote.userId !== userId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const [attachments, variants, [job]] = await Promise.all([
      db.select().from(quoteAttachmentsTable).where(eq(quoteAttachmentsTable.quoteId, id)),
      db.select().from(quoteVariantsTable).where(eq(quoteVariantsTable.quoteId, id)).orderBy(quoteVariantsTable.position),
      // Phase 105: the page offers "Open job" instead of "Start job" once one exists.
      db.select({ id: projectsTable.id }).from(projectsTable).where(and(eq(projectsTable.quoteId, id), eq(projectsTable.userId, userId))).limit(1),
    ]);

    res.json({ ...serializeQuote(quote, attachments, variants), jobId: job?.id ?? null });
  } catch (err) {
    req.log.error({ err }, "Error fetching quote");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/quotes/:id/variants
router.get("/quotes/:id/variants", requireAuth, async (req, res) => {
  try {
    const userId = getUserId(res);
    const id = req.params.id as string;

    const [quote] = await db.select().from(quotesTable).where(eq(quotesTable.id, id));
    if (!quote) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    if (quote.userId !== userId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const variants = await db
      .select()
      .from(quoteVariantsTable)
      .where(eq(quoteVariantsTable.quoteId, id))
      .orderBy(quoteVariantsTable.position);

    res.json({ variants: variants.map((v) => serializeQuoteVariant(v, normalizeProvince(quote.province) ?? normalizeProvince((quote.clientData as QuoteClientData | null)?.province))) });
  } catch (err) {
    req.log.error({ err }, "Error fetching quote variants");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/quotes/:id/variants — clone the quote's current pricing into a new variant
router.post("/quotes/:id/variants", requireAuth, requirePermission("quotes", "edit"), async (req, res) => {
  try {
    const userId = getUserId(res);
    const id = req.params.id as string;

    const [quote] = await db.select().from(quotesTable).where(eq(quotesTable.id, id));
    if (!quote) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    if (quote.userId !== userId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const existingVariants = await db
      .select()
      .from(quoteVariantsTable)
      .where(eq(quoteVariantsTable.quoteId, id));

    if (existingVariants.length >= 3) {
      res.status(400).json({ error: "A quote can have at most 3 variants" });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const cloneFrom = typeof body.cloneFromVariantId === "string"
      ? existingVariants.find(v => v.id === body.cloneFromVariantId)
      : undefined;

    const source = cloneFrom ?? quote;
    const defaultLabels = ["Good", "Better", "Best"];

    const [variant] = await db
      .insert(quoteVariantsTable)
      .values({
        quoteId: id,
        userId,
        label: typeof body.label === "string" ? body.label : (defaultLabels[existingVariants.length] ?? ""),
        description: typeof body.description === "string" ? body.description : "",
        position: existingVariants.length,
        items: (Array.isArray(source.items) ? source.items : []) as QuoteItem[],
        capitoli: (Array.isArray(source.capitoli) ? source.capitoli : []) as QuoteChapter[],
        sconto: (source.sconto as QuoteDiscount | null) ?? null,
        condizioniPagamento: Array.isArray(source.condizioniPagamento) ? source.condizioniPagamento : [],
        subtotale: source.subtotale,
        ivaPercentuale: source.ivaPercentuale,
        ivaValore: source.ivaValore,
        totale: source.totale,
      })
      .returning();

    res.status(201).json(serializeQuoteVariant(variant!, normalizeProvince(quote.province)));
  } catch (err) {
    req.log.error({ err }, "Error creating quote variant");
    res.status(500).json({ error: "Internal server error" });
  }
});

// PUT /api/quotes/:id/variants/:variantId
router.put("/quotes/:id/variants/:variantId", requireAuth, requirePermission("quotes", "edit"), async (req, res) => {
  try {
    const userId = getUserId(res);
    const { id, variantId } = req.params as { id: string; variantId: string };

    const [quote] = await db.select().from(quotesTable).where(eq(quotesTable.id, id));
    if (!quote) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    if (quote.userId !== userId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const [existing] = await db
      .select()
      .from(quoteVariantsTable)
      .where(and(eq(quoteVariantsTable.id, variantId), eq(quoteVariantsTable.quoteId, id)));
    if (!existing) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const updates: Partial<typeof existing> = {};
    // POCKET-2: quale opzione consiglia l'impresa (una sola per preventivo).
    if (typeof body.recommended === "boolean") {
      updates.recommended = body.recommended;
      if (body.recommended) await db.update(quoteVariantsTable).set({ recommended: false }).where(and(eq(quoteVariantsTable.quoteId, id), ne(quoteVariantsTable.id, variantId)));
    }
    if (typeof body.label === "string") updates.label = body.label;
    if (typeof body.description === "string") updates.description = body.description;
    if (Array.isArray(body.items)) updates.items = body.items as QuoteItem[];
    if (Array.isArray(body.capitoli)) updates.capitoli = body.capitoli as QuoteChapter[];
    if (body.sconto !== undefined) updates.sconto = body.sconto as QuoteDiscount | null;
    if (Array.isArray(body.condizioniPagamento)) updates.condizioniPagamento = body.condizioniPagamento as string[];
    if (body.subtotale !== undefined) updates.subtotale = String(body.subtotale);
    if (body.ivaPercentuale !== undefined) updates.ivaPercentuale = String(body.ivaPercentuale);
    if (body.ivaValore !== undefined) updates.ivaValore = String(body.ivaValore);
    if (body.totale !== undefined) updates.totale = String(body.totale);

    const [updated] = await db
      .update(quoteVariantsTable)
      .set(updates)
      .where(eq(quoteVariantsTable.id, variantId))
      .returning();

    res.json(serializeQuoteVariant(updated!, normalizeProvince(quote.province)));
  } catch (err) {
    req.log.error({ err }, "Error updating quote variant");
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── PREZZI-1: controllo prezzi + «Riprezza» con un tocco ────────────────────

const RepriceBody = z.object({
  items: z.array(z.object({ chapter: z.string().min(1).max(10), index: z.number().int().min(0).max(500), unitPrice: z.number().min(0).max(10_000_000) })).min(1).max(200),
});

async function ownedQuoteForPricing(userId: string, id: string, res: import("express").Response): Promise<QuoteRow | null> {
  const [quote] = await db.select().from(quotesTable).where(eq(quotesTable.id, id));
  if (!quote || quote.userId !== userId) {
    res.status(404).json({ error: "Not found" });
    return null;
  }
  return quote;
}

// GET /api/quotes/:id/price-check — voci che si discostano dal listino, dagli scontrini o dallo storico di almeno il 5 %, o sotto l'ultimo costo.
router.get("/quotes/:id/price-check", requireAuth, async (req, res) => {
  try {
    const userId = getUserId(res);
    const quote = await ownedQuoteForPricing(userId, req.params.id as string, res);
    if (!quote) return;
    const editable = !quote.pdfDownloadedAt && quote.status !== "accepted";
    const refs = await loadPriceReferences(userId, quote.id);
    const check = priceCheckChapters((quote.capitoli ?? []) as QuoteChapter[], refs);
    res.json({ ...check, editable, references: refs.length });
  } catch (err) {
    req.log.error({ err }, "Error running quote price check");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/quotes/:id/price-sources — MOTORE-2: da dove viene il prezzo di ogni voce e cosa c'è da controllare. Solo per chi lavora al preventivo: non entra nel PDF né nella pagina del cliente.
router.get("/quotes/:id/price-sources", requireAuth, requirePermission("quotes", "view"), async (req, res) => {
  try {
    const userId = getUserId(res);
    const quote = await ownedQuoteForPricing(userId, req.params.id as string, res);
    if (!quote) return;
    res.json(await loadQuotePriceSources(quote));
  } catch (err) {
    req.log.error({ err }, "Error reading quote price sources");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/quotes/:id/reprice — applica i nuovi prezzi unitari alle voci indicate; ogni totale è ricalcolato sul server.
router.post("/quotes/:id/reprice", requireAuth, requirePermission("quotes", "edit"), async (req, res) => {
  try {
    const userId = getUserId(res);
    const parsed = RepriceBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request", details: parsed.error });
      return;
    }
    const quote = await ownedQuoteForPricing(userId, req.params.id as string, res);
    if (!quote) return;
    if (quote.pdfDownloadedAt || quote.status === "accepted") {
      res.status(400).json({ error: "LOCKED", message: "Questo preventivo non si può più modificare" });
      return;
    }
    const capitoli = (quote.capitoli ?? []) as QuoteChapter[];
    for (const it of parsed.data.items) {
      const cap = capitoli.find((c) => c.lettera === it.chapter);
      if (!cap || !cap.voci[it.index]) {
        res.status(400).json({ error: "Unknown line", chapter: it.chapter, index: it.index });
        return;
      }
    }
    const before = Number(quote.totale);
    const next = repriceChapters(capitoli, parsed.data.items, Number(quote.ivaPercentuale), quote.sconto?.percentuale ?? 0);
    const [updated] = await db
      .update(quotesTable)
      .set({ capitoli: next.capitoli, subtotale: next.subtotale.toFixed(2), sconto: next.sconto, ivaValore: next.ivaValore.toFixed(2), totale: next.totale.toFixed(2), pdfUrl: null })
      .where(eq(quotesTable.id, quote.id))
      .returning();
    await writeAudit({ userId, actorType: "user", actorId: getActorUserId(res), entityType: "quote", entityId: quote.id, action: "repriced", diff: { lines: next.applied, totale: { from: before, to: next.totale } } });
    res.json({ quote: serializeQuote(updated!), applied: next.applied, totale: { from: before, to: next.totale } });
  } catch (err) {
    req.log.error({ err }, "Error repricing quote");
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /api/quotes/:id/variants/:variantId
router.delete("/quotes/:id/variants/:variantId", requireAuth, requirePermission("quotes", "edit"), async (req, res) => {
  try {
    const userId = getUserId(res);
    const { id, variantId } = req.params as { id: string; variantId: string };

    const [quote] = await db.select().from(quotesTable).where(eq(quotesTable.id, id));
    if (!quote) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    if (quote.userId !== userId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const [existing] = await db
      .select()
      .from(quoteVariantsTable)
      .where(and(eq(quoteVariantsTable.id, variantId), eq(quoteVariantsTable.quoteId, id)));
    if (!existing) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    await db.delete(quoteVariantsTable).where(eq(quoteVariantsTable.id, variantId));

    // Renumber remaining variants so `position` stays contiguous.
    const remaining = await db
      .select()
      .from(quoteVariantsTable)
      .where(eq(quoteVariantsTable.quoteId, id))
      .orderBy(quoteVariantsTable.position);
    for (let i = 0; i < remaining.length; i++) {
      if (remaining[i]!.position !== i) {
        await db.update(quoteVariantsTable).set({ position: i }).where(eq(quoteVariantsTable.id, remaining[i]!.id));
      }
    }

    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "Error deleting quote variant");
    res.status(500).json({ error: "Internal server error" });
  }
});

// PUT /api/quotes/:id
router.put("/quotes/:id", requireAuth, requirePermission("quotes", "edit"), async (req, res) => {
  try {
    const userId = getUserId(res);
    const { id } = UpdateQuoteParams.parse(req.params);
    const parsed = UpdateQuoteBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request", details: parsed.error });
      return;
    }

    const [existing] = await db
      .select()
      .from(quotesTable)
      .where(eq(quotesTable.id, id));

    if (!existing) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    if (existing.userId !== userId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    if (rejectStale(req, res, existing.updatedAt, () => serializeQuote(existing))) return;

    const updates: Partial<typeof existing> = {};
    const body = parsed.data;

    // Template entitlement and lock checks
    if (body.templateId !== undefined) {
      if (existing.pdfDownloadedAt) {
        res.status(400).json({ error: "LOCKED", message: "Template cannot be changed after PDF download" });
        return;
      }
      if (body.templateId !== "standard") {
        const [profileData] = await db
          .select({ subscriptionStatus: businessProfilesTable.subscriptionStatus, subscriptionPlan: businessProfilesTable.subscriptionPlan })
          .from(businessProfilesTable)
          .where(eq(businessProfilesTable.userId, userId));
        const isProUser = profileData?.subscriptionStatus === "active" && pianoPagante(profileData?.subscriptionPlan);
        if (!isProUser) {
          res.status(403).json({ error: "PRO_REQUIRED", message: "This template requires an active subscription" });
          return;
        }
      }
    }

    if (body.clientData !== undefined) {
      updates.clientData = body.clientData;
      updates.clientId = await ensureClientForQuote(userId, body.clientData);
      const fromClient = normalizeProvince(body.clientData.province);
      if (fromClient) updates.province = fromClient;
    }

    // Phase 0 fields are not in the generated UpdateQuoteBody (which strips
    // unknown keys), so they are validated here.
    const rawBody = req.body as Record<string, unknown>;
    if (rawBody.province !== undefined) {
      const p = rawBody.province === null ? null : normalizeProvince(String(rawBody.province));
      if (rawBody.province !== null && !p) {
        res.status(400).json({ error: "Invalid province code" });
        return;
      }
      updates.province = p;
    }
    // DATI-1: «Dove si fa il lavoro?» si può correggere anche dopo. Il nome di un capoluogo porta la sua provincia.
    if (rawBody.jobCity !== undefined) {
      const place = readJobPlace({ jobCity: rawBody.jobCity, jobProvince: rawBody.jobProvince });
      updates.jobCity = place.jobCity;
      if (place.jobProvince) updates.province = place.jobProvince;
    }
    if (rawBody.paymentSchedule !== undefined) {
      if (rawBody.paymentSchedule === null) {
        updates.paymentSchedule = null;
      } else {
        const ps = paymentScheduleSchema.safeParse(rawBody.paymentSchedule);
        if (!ps.success) {
          res.status(400).json({ error: "Invalid payment schedule", details: ps.error });
          return;
        }
        const totalForCheck = body.totale !== undefined ? Number(body.totale) : Number(existing.totale);
        const problem = validatePaymentSchedule(ps.data, totalForCheck);
        if (problem) {
          res.status(400).json({ error: problem });
          return;
        }
        updates.paymentSchedule = { ...ps.data, derived: false };
        // Keep the human-readable terms (used by PDFs/emails) in sync unless
        // the caller is explicitly editing the text in the same request.
        if (body.condizioniPagamento === undefined) updates.condizioniPagamento = paymentScheduleToText(ps.data);
      }
    } else if (body.condizioniPagamento !== undefined && existing.paymentSchedule?.derived !== false) {
      // Free-text edit with no hand-edited schedule: drop the cached one so
      // it is re-derived from the new text on read.
      updates.paymentSchedule = null;
    }
    if (body.descrizioneGenerale !== undefined) updates.descrizioneGenerale = body.descrizioneGenerale;
    if (body.items !== undefined) updates.items = body.items;
    if (body.capitoli !== undefined) updates.capitoli = body.capitoli as QuoteChapter[];
    if (body.sconto !== undefined) updates.sconto = body.sconto as QuoteDiscount | null;
    if (body.condizioniPagamento !== undefined) updates.condizioniPagamento = body.condizioniPagamento;
    if (body.titoloPreventivoRiga1 !== undefined) updates.titoloPreventivoRiga1 = body.titoloPreventivoRiga1 ?? null;
    if (body.titoloPreventivoRiga2 !== undefined) updates.titoloPreventivoRiga2 = body.titoloPreventivoRiga2 ?? null;
    if (body.note !== undefined) updates.note = body.note;
    if (body.status !== undefined) updates.status = body.status;
    if (body.subtotale !== undefined) updates.subtotale = String(body.subtotale);
    if (body.ivaPercentuale !== undefined) updates.ivaPercentuale = String(body.ivaPercentuale);
    if (body.ivaValore !== undefined) updates.ivaValore = String(body.ivaValore);
    if (body.totale !== undefined) updates.totale = String(body.totale);
    if (body.templateId !== undefined) updates.templateId = body.templateId;
    // POCKET-2: «Non incluso» (non è nel corpo generato).
    if (rawBody.exclusions !== undefined) {
      const ex = z.array(z.string().trim().min(1).max(300)).max(30).safeParse(rawBody.exclusions);
      if (!ex.success) {
        res.status(400).json({ error: "Invalid exclusions" });
        return;
      }
      updates.exclusions = ex.data;
    }

    // POCKET-2: modificare un preventivo che il cliente ha già fa la versione successiva; la sostituita resta.
    const contentKeys: (keyof typeof updates)[] = ["capitoli", "items", "sconto", "exclusions", "condizioniPagamento", "paymentSchedule", "descrizioneGenerale", "titoloPreventivoRiga1", "titoloPreventivoRiga2", "note", "totale", "subtotale", "clientData"];
    if (contentKeys.some((k) => updates[k] !== undefined) && startsNewVersion(existing)) {
      await db.insert(quoteVersionsTable).values({ quoteId: id, userId, version: existing.version, total: String(existing.totale), snapshot: snapshotOf(existing) });
      updates.version = existing.version + 1;
      updates.revisionOpen = true;
    }

    const [updated] = await db
      .update(quotesTable)
      .set(updates)
      .where(eq(quotesTable.id, id))
      .returning();

    res.json(serializeQuote(updated!));
  } catch (err) {
    req.log.error({ err }, "Error updating quote");
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /api/quotes/:id
router.delete("/quotes/:id", requireAuth, requirePermission("quotes", "full"), async (req, res) => {
  try {
    const userId = getUserId(res);
    const { id } = DeleteQuoteParams.parse(req.params);

    const [existing] = await db
      .select()
      .from(quotesTable)
      .where(eq(quotesTable.id, id));

    if (!existing) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    if (existing.userId !== userId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    await db.delete(quotesTable).where(eq(quotesTable.id, id));
    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "Error deleting quote");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/quotes/:id/versions: le versioni già inviate prima di quella attuale, dalla più nuova.
router.get("/quotes/:id/versions", requireAuth, requirePermission("quotes", "view"), async (req, res) => {
  try {
    const userId = getUserId(res);
    const { id } = GetQuoteParams.parse(req.params);
    const [existing] = await db.select({ userId: quotesTable.userId, version: quotesTable.version, revisionOpen: quotesTable.revisionOpen }).from(quotesTable).where(eq(quotesTable.id, id));
    if (!existing) { res.status(404).json({ error: "Not found" }); return; }
    if (existing.userId !== userId) { res.status(403).json({ error: "Forbidden" }); return; }
    const rows = await db.select().from(quoteVersionsTable).where(eq(quoteVersionsTable.quoteId, id)).orderBy(desc(quoteVersionsTable.version));
    res.json({ current: existing.version, revisionOpen: existing.revisionOpen, versions: rows.map((r) => ({ version: r.version, total: Number(r.total), replacedAt: r.createdAt.toISOString(), snapshot: r.snapshot })) });
  } catch (err) {
    req.log.error({ err }, "Error listing quote versions");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/quotes/:id/mark-won: il cliente ha detto sì fuori dalla pagina (una telefonata, un messaggio, di
// persona), quindi lo registra l'impresa. Stesso effetto dell'accettazione online: stato accettato, i
// promemoria si fermano, partono le automazioni "quote.accepted". Solo un preventivo inviato; con più opzioni
// serve quella scelta. Non è una firma: il nome registrato dice che l'ha segnato l'impresa.
router.post("/quotes/:id/mark-won", requireAuth, requirePermission("quotes", "edit"), async (req, res) => {
  try {
    const userId = getUserId(res);
    const { id } = DeleteQuoteParams.parse(req.params);
    const body = z.object({ variantId: z.string().max(100).optional() }).safeParse(req.body ?? {});
    if (!body.success) { res.status(400).json({ error: "Invalid parameters" }); return; }
    const [existing] = await db.select().from(quotesTable).where(eq(quotesTable.id, id));
    if (!existing) { res.status(404).json({ error: "Not found" }); return; }
    if (existing.userId !== userId) { res.status(403).json({ error: "Forbidden" }); return; }
    if (existing.status === "accepted") { res.json(serializeQuote(existing)); return; }
    if (existing.status !== "unlocked") { res.status(400).json({ error: "NOT_SENT", message: "Invia il preventivo prima di segnarlo come vinto." }); return; }
    const variants = await db.select().from(quoteVariantsTable).where(eq(quoteVariantsTable.quoteId, id)).orderBy(quoteVariantsTable.position);
    let variantUpdates: Partial<typeof existing> = {};
    let acceptedVariantId: string | null = null;
    if (variants.length > 0) {
      const chosen = variants.find((v) => v.id === body.data.variantId) ?? (variants.length === 1 ? variants[0] : undefined);
      if (!chosen) { res.status(400).json({ error: "VARIANT_REQUIRED", message: "Scegli prima una delle opzioni." }); return; }
      acceptedVariantId = chosen.id;
      variantUpdates = { items: chosen.items, capitoli: chosen.capitoli, sconto: chosen.sconto, condizioniPagamento: chosen.condizioniPagamento, subtotale: chosen.subtotale, ivaPercentuale: chosen.ivaPercentuale, ivaValore: chosen.ivaValore, totale: chosen.totale };
    }
    const [updated] = await db
      .update(quotesTable)
      .set({ ...variantUpdates, status: "accepted", acceptedAt: new Date(), acceptedByName: `Segnato come vinto da ${getUserName(res)}`, acceptedIp: null, acceptedVariantId, declinedAt: null, declinedReason: null, nextFollowUpAt: null })
      .where(and(eq(quotesTable.id, id), eq(quotesTable.status, "unlocked")))
      .returning();
    if (!updated) { res.status(409).json({ error: "CHANGED", message: "Il preventivo è appena cambiato. Ricaricalo." }); return; }
    await raiseAutomation({ event: "quote.accepted", userId, entityType: "quote", entityId: updated.id, payload: { acceptedByName: updated.acceptedByName, markedByCompany: true } });
    await writeAudit({ userId, actorType: "user", actorId: getActorUserId(res), entityType: "quote", entityId: updated.id, action: "marked_won" });
    await recordQuotePrices(updated.id);
    res.json(serializeQuote(updated));
  } catch (err) {
    req.log.error({ err }, "Error marking quote won");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/quotes/:id/archive
router.post("/quotes/:id/archive", requireAuth, requirePermission("quotes", "full"), async (req, res) => {
  try {
    const userId = getUserId(res);
    const { id } = DeleteQuoteParams.parse(req.params);
    const [existing] = await db.select().from(quotesTable).where(eq(quotesTable.id, id));
    if (!existing) { res.status(404).json({ error: "Not found" }); return; }
    if (existing.userId !== userId) { res.status(403).json({ error: "Forbidden" }); return; }
    const [updated] = await db
      .update(quotesTable)
      .set({ archivedAt: new Date(), archivedByName: getUserName(res) })
      .where(eq(quotesTable.id, id))
      .returning();
    res.json(serializeQuote(updated));
  } catch (err) {
    req.log.error({ err }, "Error archiving quote");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/quotes/:id/restore
router.post("/quotes/:id/restore", requireAuth, requirePermission("quotes", "full"), async (req, res) => {
  try {
    const userId = getUserId(res);
    const { id } = DeleteQuoteParams.parse(req.params);
    const [existing] = await db.select().from(quotesTable).where(eq(quotesTable.id, id));
    if (!existing) { res.status(404).json({ error: "Not found" }); return; }
    if (existing.userId !== userId) { res.status(403).json({ error: "Forbidden" }); return; }
    const [updated] = await db
      .update(quotesTable)
      .set({ archivedAt: null, archivedByName: null })
      .where(eq(quotesTable.id, id))
      .returning();
    res.json(serializeQuote(updated));
  } catch (err) {
    req.log.error({ err }, "Error restoring quote");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/quotes/:id/generate-pdf
router.post("/quotes/:id/generate-pdf", requireAuth, requirePermission("quotes", "edit"), async (req, res) => {
  try {
    const userId = getUserId(res);
    const { id } = GenerateQuotePdfParams.parse(req.params);

    const [quote] = await db
      .select()
      .from(quotesTable)
      .where(eq(quotesTable.id, id));

    if (!quote) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    if (quote.userId !== userId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const [profile] = await db
      .select()
      .from(businessProfilesTable)
      .where(eq(businessProfilesTable.userId, userId));

    // Trial auto-unlock
    let unlockedPlan = quote.unlockedWithPlan;
    if (quote.status === "draft" && profile?.subscriptionStatus !== "active") {
      unlockedPlan = await tryTrialUnlock(quote, profile ?? null, req.log);
      if (!unlockedPlan) {
        res.status(402).json({ error: "Payment required", code: "trial_expired" });
        return;
      }
    }

    // PREZZI-2: filigrana solo sul piano gratuito.
    const withWatermark = pdfConMarchio({ unlockedWithPlan: unlockedPlan }, profile);

    // Generate server-side PDF with pdfmake
    const pdfBuffer = await generateQuotePdfBuffer(quote, profile ?? null, withWatermark);

    // Upload to Object Storage
    const dateStr = new Date().toISOString().split("T")[0];
    const numero = quote.numeroPreventivoData?.replace(/\//g, "_") || quote.id.slice(0, 4).toUpperCase();
    const cleanNumero = numero.replace(/[^a-zA-Z0-9_\-.]/g, "_");
    const subPath = `quote-pdfs/${userId}/${dateStr}/${cleanNumero}.pdf`;
    const pdfPath = await objectStorage.uploadObjectBuffer({
      subPath,
      buffer: pdfBuffer,
      contentType: "application/pdf",
    });

    // Track first download time (lock editing after this point)
    if (!quote.pdfDownloadedAt) {
      await db
        .update(quotesTable)
        .set({ pdfDownloadedAt: new Date() })
        .where(eq(quotesTable.id, id));
    }
    // DATI-1: il PDF è uscito; da qui i prezzi delle voci contano.
    await recordQuotePrices(id);

    res.json({ pdfUrl: pdfPath, isDraft: withWatermark });
  } catch (err) {
    req.log.error({ err }, "Error generating PDF");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/quotes/:id/send-pdf-email — send quote PDF to client via email
router.post("/quotes/:id/send-pdf-email", requireAuth, requirePermission("quotes", "edit"), async (req, res) => {
  try {
    const userId = getUserId(res);
    const id = req.params.id as string;
    const { toEmail, clientName } = req.body as { toEmail?: string; clientName?: string };
    await sendQuoteByEmail({ userId, quoteId: id, toEmail: toEmail ?? "", clientName, actorId: getActorUserId(res), log: req.log });
    res.json({ success: true });
  } catch (err) {
    if (err instanceof QuoteSendError) {
      if (err.code === "BAD_EMAIL") res.status(400).json({ error: err.message });
      else if (err.code === "NOT_FOUND") res.status(404).json({ error: err.message });
      else res.status(402).json({ error: err.message, code: "PAYMENT_REQUIRED" });
      return;
    }
    req.log.error({ err }, "Error sending quote PDF email");
    const message = err instanceof Error ? err.message : "Error sending the email";
    res.status(500).json({ error: message });
  }
});

// POST /api/quotes/:id/duplicate — clone a quote as a new draft
// ── SEC-4: the customer's link (/p/…) — see quotes/publicLink.ts ────────────

// GET /api/quotes/:id/public-link — the link's state, changes nothing.
router.get("/quotes/:id/public-link", requireAuth, async (req, res) => {
  try {
    const quote = await ownedQuote(getUserId(res), req.params.id as string);
    if (!quote) { res.status(404).json({ error: "Not found" }); return; }
    res.json(await publicQuoteLink(quote, { share: false }));
  } catch (err) {
    req.log.error({ err }, "Error reading quote public link");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/quotes/:id/public-link — "Copia il link": makes the link (a new one
// after a revocation) and moves its expiry forward.
router.post("/quotes/:id/public-link", requireAuth, requirePermission("quotes", "edit"), async (req, res) => {
  try {
    const quote = await ownedQuote(getUserId(res), req.params.id as string);
    if (!quote) { res.status(404).json({ error: "Not found" }); return; }
    if (quote.status !== "unlocked" && quote.status !== "accepted") {
      res.status(409).json({ error: "QUOTE_NOT_SHAREABLE", message: "Sblocca il preventivo prima di condividerlo." });
      return;
    }
    res.json(await publicQuoteLink(quote, { share: true }));
  } catch (err) {
    req.log.error({ err }, "Error sharing quote public link");
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /api/quotes/:id/public-link — "Revoca il link": every link sent so far
// stops working and the automatic reminders stop.
router.delete("/quotes/:id/public-link", requireAuth, requirePermission("quotes", "edit"), async (req, res) => {
  try {
    const userId = getUserId(res);
    const quote = await ownedQuote(userId, req.params.id as string);
    if (!quote) { res.status(404).json({ error: "Not found" }); return; }
    if (!(await revokePublicQuoteLink(quote))) {
      res.status(503).json({ error: "LINKS_NOT_READY", message: "La revoca del link non è ancora attiva." });
      return;
    }
    await db.update(quotesTable).set({ nextFollowUpAt: null }).where(and(eq(quotesTable.id, quote.id), eq(quotesTable.userId, userId)));
    await writeAudit({ userId, actorType: "user", actorId: getActorUserId(res), entityType: "quote", entityId: quote.id, action: "public_link_revoked" });
    res.json(await publicQuoteLink(quote, { share: false }));
  } catch (err) {
    req.log.error({ err }, "Error revoking quote public link");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/quotes/:id/duplicate", requireAuth, requirePermission("quotes", "edit"), async (req, res) => {
  try {
    const userId = getUserId(res);
    const id = req.params.id as string;

    const [original] = await db
      .select()
      .from(quotesTable)
      .where(eq(quotesTable.id, id));

    if (!original) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    if (original.userId !== userId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const [newQuote] = await db.transaction(async (tx) => {
      // Row lock the user's business profile record to prevent concurrent quote creation
      await tx.execute(sql`SELECT user_id FROM ${businessProfilesTable} WHERE user_id = ${userId} FOR UPDATE`);

      const newNumeroPreventivoData = await generateNumeroPreventivo(userId);

      return await tx
        .insert(quotesTable)
        .values({
          userId,
          rawInput: original.rawInput,
          descrizioneGenerale: original.descrizioneGenerale,
          companySnapshot: (original.companySnapshot as QuoteCompanySnapshot | null) ?? null,
          items: (Array.isArray(original.items) ? original.items : []) as QuoteItem[],
          capitoli: (Array.isArray(original.capitoli) ? original.capitoli : []) as QuoteChapter[],
          sconto: (original.sconto as QuoteDiscount | null) ?? null,
          condizioniPagamento: Array.isArray(original.condizioniPagamento) ? original.condizioniPagamento : [],
          titoloPreventivoRiga1: original.titoloPreventivoRiga1,
          titoloPreventivoRiga2: original.titoloPreventivoRiga2,
          numeroPreventivoData: newNumeroPreventivoData,
          subtotale: original.subtotale,
          ivaPercentuale: original.ivaPercentuale,
          ivaValore: original.ivaValore,
          totale: original.totale,
          note: original.note,
          status: "draft",
          pdfUrl: null,
          pdfDownloadedAt: null,
          templateId: original.templateId ?? "standard",
        })
        .returning();
    });

    await linkQuoteToClient(newQuote!, null, { applyDefaultTerms: false });
    await copyAiOriginal(original.id, newQuote!.id);

    res.status(201).json(serializeQuote(newQuote));
  } catch (err) {
    req.log.error({ err }, "Error duplicating quote");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/quotes/:id/regenerate — re-run AI on an existing quote
router.post("/quotes/:id/regenerate", requireAuth, requirePermission("quotes", "edit"), aiCallLimiter, requireAiBudget, async (req, res) => {
  try {
    const userId = getUserId(res);
    const id = req.params.id as string;
    const body = RegenerateQuoteBody.parse(req.body);

    const [quote] = await db
      .select()
      .from(quotesTable)
      .where(eq(quotesTable.id, id));

    if (!quote) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    if (quote.userId !== userId) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (quote.pdfDownloadedAt) {
      res.status(409).json({ error: "Cannot regenerate a quote that has already been downloaded" });
      return;
    }

    const inputText = body.newDescription?.trim() || quote.rawInput;
    const keepClientData = body.keepClientData !== false;

    const currentClientData = keepClientData
      ? (quote.clientData as QuoteClientData)
      : undefined;

    let userMessage = inputText;
    if (currentClientData?.nome) {
      userMessage = `Client data (do NOT regenerate, use these exact values):
- Name/Company Name: ${currentClientData.nome}
- Address: ${currentClientData.indirizzo || ""}

Job description: ${inputText}`;
    }

    // MOTORE-1: rifare un preventivo passa dallo stesso motore del preventivo nuovo.
    let draft: EngineQuote;
    try {
      draft = await generateQuote({
        userId, channel: "web", rawInput: inputText, userMessage, client: currentClientData ?? null,
        jobCity: quote.jobCity, jobProvince: quote.province, templateId: quote.templateId ?? undefined, regeneration: true, log: req.log,
      });
    } catch (err) {
      if (!(err instanceof EngineError)) throw err;
      res.status(422).json(engineErrorBody(err.code, false));
      return;
    }

    let capitoli: QuoteChapter[] = draft.capitoli;
    if (quote.templateId === "arosio" || quote.templateId === "mariagrazia") {
      capitoli = await enrichVociDescrizioni(capitoli, userId);
    }

    const resolvedClientData: QuoteClientData = keepClientData && currentClientData?.nome ? currentClientData : draft.cliente;

    const [updated] = await db
      .update(quotesTable)
      .set({
        rawInput: inputText,
        clientData: resolvedClientData,
        descrizioneGenerale: draft.descrizioneGenerale,
        items: [],
        capitoli,
        sconto: draft.sconto,
        condizioniPagamento: draft.condizioniPagamento,
        titoloPreventivoRiga1: draft.titoloRiga1,
        titoloPreventivoRiga2: draft.titoloRiga2,
        numeroPreventivoData: quote.numeroPreventivoData,
        subtotale: draft.subtotale.toFixed(2),
        ivaPercentuale: draft.ivaPercentuale.toFixed(3),
        ivaValore: draft.ivaValore.toFixed(2),
        totale: draft.totale.toFixed(2),
        note: draft.note,
        promptTokens: draft.usage.promptTokens,
        completionTokens: draft.usage.completionTokens,
        totalTokens: draft.usage.totalTokens,
        modelUsed: draft.usage.model,
        apiCost: draft.usage.apiCost.toFixed(6),
      })
      .where(eq(quotesTable.id, id))
      .returning();

    // DATI-1: la rigenerazione è una proposta nuova; da qui vale questa.
    await saveAiOriginal({ quoteId: id, userId, kind: "ia", channel: updated!.source ?? "web", model: draft.usage.model, context: { ...draft.context, regenerated: true }, capitoli: withSources(capitoli, draft.original) });

    res.json(serializeQuote(updated!));
  } catch (err) {
    req.log.error({ err }, "Error regenerating quote");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/quotes/:id/upgrade-to-capitolato — rewrite descriptions in professional capitolato style (Pro only)
router.post("/quotes/:id/upgrade-to-capitolato", requireAuth, requirePermission("quotes", "edit"), aiCallLimiter, requireAiBudget, async (req, res) => {
  try {
    const userId = getUserId(res);
    const id = req.params.id as string;

    const [quote] = await db.select().from(quotesTable).where(eq(quotesTable.id, id));
    if (!quote) { res.status(404).json({ error: "Not found" }); return; }
    if (quote.userId !== userId) { res.status(403).json({ error: "Forbidden" }); return; }

    // Tutti i piani a pagamento
    const [profile] = await db
      .select({ subscriptionPlan: businessProfilesTable.subscriptionPlan, subscriptionStatus: businessProfilesTable.subscriptionStatus })
      .from(businessProfilesTable)
      .where(eq(businessProfilesTable.userId, userId));

    const isProUser = profile?.subscriptionStatus === "active" && pianoPagante(profile?.subscriptionPlan);
    if (!isProUser) {
      res.status(403).json({ error: "A paid plan is required", code: "PRO_REQUIRED" });
      return;
    }

    const capitoli = Array.isArray(quote.capitoli) ? (quote.capitoli as QuoteChapter[]) : [];
    if (capitoli.length === 0) {
      res.status(400).json({ error: "The quote has no chapters to enrich" });
      return;
    }

    const capitolatoPrompt = CAPITOLATO_REWRITE_PROMPT;

    const inputCapitoli = JSON.stringify(capitoli.map(cap => ({
      lettera: cap.lettera,
      titolo: cap.titolo,
      osservazione: cap.osservazione,
      voci: cap.voci.map(v => ({
        descrizione: v.descrizione,
        um: v.um,
        quantita: v.quantita,
        prezzo_unitario: v.prezzoUnitario,
        totale: v.totale,
      })),
      subtotale: cap.subtotale,
    })));

    const completion = await openai.chat.completions.create({
      model: "gpt-4o",
      max_completion_tokens: 8192,
      messages: [
        { role: "system", content: capitolatoPrompt },
        { role: "user", content: `Ecco il preventivo da arricchire in stile capitolato:\n${inputCapitoli}` },
      ],
    });
    recordAiUsage({ userId, model: "gpt-4o", kind: "ai_text", usage: completion.usage, relatedEntityType: "quote_capitolato" });

    const content = completion.choices[0]?.message?.content ?? "{}";
    let aiData: { capitoli?: Array<{ lettera?: string; titolo?: string; osservazione?: string; voci?: Array<{ descrizione?: string; um?: string; quantita?: number; prezzo_unitario?: number; totale?: number }>; subtotale?: number }> };

    try {
      const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
      aiData = JSON.parse(cleaned);
    } catch {
      req.log.error({ content }, "Failed to parse AI JSON in upgrade-to-capitolato");
      res.status(500).json({ error: "AI returned invalid JSON" });
      return;
    }

    // Validate: AI must return exactly the same number of chapters and voci counts
    const aiCapitoli = aiData.capitoli ?? [];
    if (aiCapitoli.length !== capitoli.length) {
      req.log.error({ aiCount: aiCapitoli.length, origCount: capitoli.length }, "AI chapter count mismatch in upgrade-to-capitolato");
      res.status(500).json({ error: "Invalid AI response: chapter structure doesn't match" });
      return;
    }
    for (let i = 0; i < aiCapitoli.length; i++) {
      const aiVoci = aiCapitoli[i]?.voci ?? [];
      const origVoci = capitoli[i]?.voci ?? [];
      if (aiVoci.length !== origVoci.length) {
        req.log.error({ chapIdx: i, aiVociCount: aiVoci.length, origVociCount: origVoci.length }, "AI voci count mismatch");
        res.status(500).json({ error: "Invalid AI response: item count doesn't match in chapter " + (i + 1) });
        return;
      }
    }

    // Build updated chapters: ONLY take `descrizione` from AI; preserve all economic data from originals
    const updatedCapitoli: QuoteChapter[] = capitoli.map((orig, i) => {
      const aiCap = aiCapitoli[i]!;
      return {
        lettera: orig.lettera,
        titolo: orig.titolo,
        osservazione: orig.osservazione,
        voci: orig.voci.map((origV, vi) => ({
          descrizione: aiCap.voci?.[vi]?.descrizione ?? origV.descrizione,
          um: origV.um,
          quantita: origV.quantita,
          prezzoUnitario: origV.prezzoUnitario,
          totale: origV.totale,
        })),
        subtotale: orig.subtotale,
      };
    });

    const [updated] = await db
      .update(quotesTable)
      .set({ capitoli: updatedCapitoli, capitolatoPro: true })
      .where(eq(quotesTable.id, id))
      .returning();

    // DATI-1: cambiano solo le descrizioni; l'originale segue i nomi nuovi, i prezzi restano di chi li ha messi.
    await renameAiOriginalLines(id, capitoli, updatedCapitoli);

    res.json(serializeQuote(updated!));
  } catch (err) {
    req.log.error({ err }, "Error upgrading quote to capitolato");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/quotes/:id/generate-pdf-pro — server-side PDF for capitolato quotes (Pro only)
router.post("/quotes/:id/generate-pdf-pro", requireAuth, requirePermission("quotes", "edit"), async (req, res) => {
  try {
    const userId = getUserId(res);
    const id = req.params.id as string;

    const [quote] = await db.select().from(quotesTable).where(eq(quotesTable.id, id));
    if (!quote) { res.status(404).json({ error: "Not found" }); return; }
    if (quote.userId !== userId) { res.status(403).json({ error: "Forbidden" }); return; }
    if (!quote.capitolatoPro) {
      res.status(400).json({ error: "The quote hasn't been enriched into detailed-specification format" });
      return;
    }

    // Tutti i piani a pagamento
    const [profile] = await db
      .select()
      .from(businessProfilesTable)
      .where(eq(businessProfilesTable.userId, userId));

    const isProUser = profile?.subscriptionStatus === "active" && pianoPagante(profile?.subscriptionPlan);
    if (!isProUser) {
      res.status(403).json({ error: "A paid plan is required", code: "PRO_REQUIRED" });
      return;
    }

    // Generate the PDF
    const pdfBuffer = await generateCapitolatoPdfBuffer(quote, profile ?? null);

    // Upload to Object Storage
    const subPath = `capitolato-pdfs/${userId}/${randomUUID()}.pdf`;
    const pdfPath = await objectStorage.uploadObjectBuffer({
      subPath,
      buffer: pdfBuffer,
      contentType: "application/pdf",
    });

    // Persist the URL on the quote
    await db
      .update(quotesTable)
      .set({ capitolatoPdfUrl: pdfPath })
      .where(eq(quotesTable.id, id));

    res.json({ pdfUrl: pdfPath, quoteId: id });
  } catch (err) {
    req.log.error({ err }, "Error generating Pro PDF");
    res.status(500).json({ error: "Internal server error" });
  }
});


// POST /api/quotes/manual — create a manually-built quote (no AI)
router.post("/quotes/manual", requireAuth, requirePermission("quotes", "edit"), async (req, res) => {
  try {
    const userId = getUserId(res);
    const result = await createManualQuote(userId, req.body as ManualQuoteInput);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error, details: result.details, code: result.status === 429 ? "QUOTA_EXCEEDED" : undefined });
      return;
    }
    res.status(201).json(serializeQuote(result.quote));
  } catch (err) {
    req.log.error({ err }, "Error creating manual quote");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/quotes/suggest-item-description — AI helper for manual quote items
router.post("/quotes/suggest-item-description", requireAuth, requirePermission("quotes", "edit"), aiCallLimiter, requireAiBudget, async (req, res) => {
  try {
    const { brief, context } = req.body as { brief?: string; context?: string };
    if (!brief || typeof brief !== "string" || !brief.trim()) {
      res.status(400).json({ error: "brief is required" });
      return;
    }

    const systemPrompt = `Sei un esperto di preventivi per l'edilizia e artigianato italiano.
Genera UNA sola descrizione professionale e tecnica per una voce di lavoro/materiale da inserire in un computo metrico.
La descrizione deve essere precisa, professionale e in italiano. Massimo 2 righe. Solo la descrizione, nessun'altra spiegazione.`;

    const userMsg = context
      ? `Progetto: ${context}\nVoce di lavoro: ${brief}`
      : `Voce di lavoro: ${brief}`;

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMsg },
      ],
      max_tokens: 150,
      temperature: 0.4,
    });
    recordAiUsage({ userId: getUserId(res), model: "gpt-4o-mini", kind: "ai_text", usage: completion.usage, relatedEntityType: "quote_item_description" });

    const description = completion.choices[0]?.message?.content?.trim() ?? brief;
    res.json({ description });
  } catch (err) {
    req.log.error({ err }, "Error suggesting item description");
    res.status(500).json({ error: "Internal server error" });
  }
});

// Enriches voce descriptions in both deterministic paths with AI-generated capitolato-style text.
// Prices, quantities, and UMs are NEVER touched — only `descrizione` is expanded.
// Falls back to original descriptions silently if the AI call fails.
async function enrichVociDescrizioni<T extends {
  lettera: string;
  titolo: string;
  voci: Array<{ descrizione: string; um: string } & Record<string, unknown>>;
}>(chapters: T[], userId: string): Promise<T[]> {
  const flat: Array<{ ci: number; vi: number; i: number; cap: string; t: string; um: string }> = [];
  for (let ci = 0; ci < chapters.length; ci++) {
    for (let vi = 0; vi < chapters[ci].voci.length; vi++) {
      flat.push({
        ci, vi, i: flat.length,
        cap: `${chapters[ci].lettera}. ${chapters[ci].titolo}`,
        t: chapters[ci].voci[vi].descrizione,
        um: chapters[ci].voci[vi].um,
      });
    }
  }
  if (flat.length === 0) return chapters;

  const ENRICH_PROMPT = ENRICH_VOCI_PROMPT;

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      max_completion_tokens: 8192,
      messages: [
        { role: "system", content: ENRICH_PROMPT },
        { role: "user", content: JSON.stringify(flat.map(f => ({ i: f.i, cap: f.cap, t: f.t, um: f.um }))) },
      ],
    });
    recordAiUsage({ userId, model: "gpt-4o-mini", kind: "ai_text", usage: completion.usage, relatedEntityType: "quote_enrich" });
    const raw = completion.choices[0]?.message?.content ?? "[]";
    const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
    const enriched: Array<{ i: number; d: string }> = JSON.parse(cleaned);
    const result: T[] = chapters.map(c => ({ ...c, voci: c.voci.map(v => ({ ...v })) }));
    for (const { i, d } of enriched) {
      const f = flat[i];
      if (f && d) {
        (result[f.ci].voci[f.vi] as { descrizione: string }).descrizione = d;
      }
    }
    return result;
  } catch {
    return chapters;
  }
}

// Restituisce una descrizione professionale italiana per un capitolo in base al titolo.
// Usata nei percorsi deterministici per popolare osservazione al posto del generico "Voce ordinaria".
function getChapterDescription(titolo: string): string {
  const t = titolo.toLowerCase().trim();
  const MAP: Record<string, string> = {
    demolizioni: "Comprende tutti i lavori di demolizione, rimozione di strutture esistenti e smaltimento del materiale di risulta",
    costruzioni: "Comprende i lavori di costruzione, carpenteria strutturale, getti in calcestruzzo armato e opere murarie",
    giardino: "Comprende i lavori di sistemazione delle aree esterne, giardino e pertinenze",
    muratura: "Comprende i lavori di muratura, tamponature, chiusure e tramezzi",
    generale: "Comprende le lavorazioni di carattere generale, noleggi, opere provvisionali e oneri accessori",
    finiture: "Comprende i lavori di finitura superficiale, tinteggiatura e rifinitura",
    pavimentazioni: "Comprende la posa in opera di pavimentazioni, rivestimenti e zoccolini",
    rivestimenti: "Comprende la posa in opera di rivestimenti verticali e orizzontali",
    impianti: "Comprende gli impianti tecnologici, idraulico-sanitari ed elettrici",
    strutture: "Comprende le opere strutturali in calcestruzzo armato e acciaio",
    impermeabilizzazioni: "Comprende le lavorazioni di impermeabilizzazione e protezione dall'acqua",
    isolamenti: "Comprende i lavori di isolamento termico e acustico",
    infissi: "Comprende la fornitura e posa in opera di infissi, serramenti e porte",
    tinteggiature: "Comprende i lavori di tinteggiatura, verniciatura e trattamenti delle superfici",
    verniciature: "Comprende i lavori di verniciatura, tinteggiatura e trattamenti protettivi delle superfici",
    falegnameria: "Comprende i lavori di falegnameria, opere in legno e complementi d'arredo",
    varie: "Comprende le lavorazioni varie e opere accessorie non diversamente classificate",
    ponteggi: "Comprende l'installazione, il noleggio e lo smontaggio dei ponteggi e delle opere provvisionali",
    scavi: "Comprende i lavori di scavo, sbancamento e movimentazione terra",
    fondazioni: "Comprende le opere di fondazione e consolidamento del terreno",
    intonaci: "Comprende i lavori di intonacatura e rasatura delle superfici interne ed esterne",
    coperture: "Comprende i lavori di copertura, tetti e impermeabilizzazione",
    serramenti: "Comprende la fornitura e posa in opera di serramenti e schermature solari",
    controsoffitti: "Comprende la realizzazione di controsoffitti e contropareti",
    ripristini: "Comprende i lavori di ripristino, riparazione e messa a norma",
    noleggi: "Comprende il noleggio di macchine, attrezzature e mezzi d'opera",
    cantiere: "Comprende le opere di predisposizione cantiere, recinzioni e sicurezza",
    cappotto: "Comprende la posa di isolamento a cappotto esterno e relativa rasatura",
    idraulico: "Comprende l'impianto idraulico, sanitario e di distribuzione acqua",
    elettrico: "Comprende l'impianto elettrico, illuminazione e quadri di distribuzione",
  };
  if (MAP[t]) return MAP[t];
  for (const [key, desc] of Object.entries(MAP)) {
    if (t.includes(key)) return desc;
  }
  const cap = titolo.charAt(0).toUpperCase() + titolo.slice(1).toLowerCase();
  return `Comprende i lavori di ${cap.toLowerCase()} come da computo metrico allegato`;
}

// Fallback price estimation for tabular computo metrico voci (Brianza/Milano market rates 2026).
// Uses earliest-match strategy: the keyword appearing FIRST in the description wins,
// preventing secondary words (e.g. "scalini" in a tiling description) from hijacking the price.
function estimatePriceForVoce(categoria: string, descrizione: string, um: string): number {
  const desc = descrizione.toLowerCase();
  const cat = categoria.toLowerCase();
  const unit = um.toLowerCase();

  // Priority-ordered keyword → price map (Brianza/Milano market rates 2026)
  // Order matters: put more specific/primary terms before generic ones.
  // The keyword that appears EARLIEST in the description wins (not first in this list).
  const keywordPrices: Array<[string, number]> = [
    // ── Demolizioni ─────────────────────────────────────────────────────────
    ["scavo", 85],
    ["scrostamento", 32],
    ["rimozione marciapiede", 38],
    ["rimozione", 38],
    ["demolizione solaio", 350],
    ["demolizione scala", 400],
    ["demolizione massetto", 48],
    ["demolizione tramezzi", 48],
    ["demolizione", 48],
    // ── Impermeabilizzazioni ─────────────────────────────────────────────────
    ["guaina impermeabile", 42],
    ["guaina", 40],
    ["impermeabilizzazione mapelastic", 55],
    ["impermeabilizzazione", 48],
    ["membrana bugnata", 24],
    ["membrana", 22],
    // ── Isolamento ───────────────────────────────────────────────────────────
    ["cappotto esterno", 80],
    ["cappotto", 78],
    ["polistirene espanso", 34],
    ["polistirene", 32],
    ["igloo", 65],
    ["vespaio", 75],
    ["barriera anti radon", 12],
    ["barriera", 12],
    // ── Intonaci e rasature ──────────────────────────────────────────────────
    ["intonachino ai silicati", 28],
    ["intonaco al grezzo", 40],
    ["intonaco civile", 45],
    ["intonaco", 42],
    ["rasatura", 22],
    ["ripristino intonaco", 48],
    ["ripristino", 48],
    // ── Pavimentazioni e rivestimenti ────────────────────────────────────────
    ["piastrellatura", 95],
    ["pavimentazione con piastrelle", 90],
    ["pavimentazione", 85],
    ["rivestimento gradini", 90],
    ["rivestimento", 75],
    ["zoccolatura", 32],
    ["zoccolino", 25],
    ["massetto", 38],
    // ── Strutture in c.a. ────────────────────────────────────────────────────
    ["soletta in c.a.", 140],
    ["soletta", 130],
    ["muretto di contenimento", 380],
    ["muretto in c.a.", 380],
    ["muretto", 320],
    ["getto in cls", 110],
    ["getto cls", 110],
    ["getto", 100],
    ["cls armato", 120],
    ["cls", 110],
    ["sottofondo", 38],
    // ── Gradini e scale ──────────────────────────────────────────────────────
    ["formazione n.", 1200],
    ["formazione marciapiede", 85],
    ["formazione scalini", 1800],
    ["formazione scala", 2200],
    ["formazione", 80],
    ["scalini in cemento", 1800],
    ["scalini in pietra", 2800],
    ["scalini", 1800],
    ["gradini", 1800],
    ["gradino", 400],
    // ── Ponteggi ─────────────────────────────────────────────────────────────
    ["noleggio ponteggio", 8],
    ["ponteggio", 18],
    ["noleggio", 10],
    // ── Facciate e gronde ─────────────────────────────────────────────────────
    ["sotto gronda", 55],
    ["grondaia in alluminio", 48],
    ["grondaia", 45],
    ["pluviale", 180],
    ["gocciolatoio", 30],
    // ── Serramenti e aperture ────────────────────────────────────────────────
    ["monoblocco", 1600],
    ["porta finestra", 1800],
    ["porta d'ingresso", 2200],
    ["apertura nuova porta", 900],
    ["porta", 1400],
    ["finestra", 900],
    ["davanzali e soglie", 280],
    ["davanzale", 260],
    ["soglie", 260],
    ["soglia", 260],
    ["architrave", 350],
    ["telaio", 600],
    ["chiusura vano", 450],
    ["chiusura porta", 450],
    ["chiusura", 400],
    ["adeguamento muratura", 350],
    // ── Tubazioni e drenaggi ─────────────────────────────────────────────────
    ["tubazione di drenaggio", 38],
    ["tubazione fognaria", 55],
    ["tubazione", 38],
    ["tnt", 12],
    ["colonna montante", 95],
    ["colonna", 90],
    ["rete fognaria", 60],
    ["scarico acque nere", 60],
    ["scarico acque meteoriche", 48],
    ["scarico", 45],
    ["canaletta", 65],
    ["pozzetto", 280],
    ["piletta", 180],
    // ── Rinterri e trasporti ─────────────────────────────────────────────────
    ["rinterro parziale", 28],
    ["rinterro con ciottoli", 35],
    ["rinterro", 28],
    ["trasporto", 18],
    // ── Balconi ──────────────────────────────────────────────────────────────
    ["sistemazione balconi", 3200],
    ["balcone", 3200],
    ["balconi", 3200],
    // ── Verniciature e trattamenti ───────────────────────────────────────────
    ["idropulizia", 22],
    ["trattamento passivizzante", 28],
    ["verniciatura con smalto", 420],
    ["verniciatura a spruzzo", 22],
    ["verniciatura", 380],
    ["pulizia e scartavetratura", 320],
    ["pulizia", 320],
    ["trattamento", 32],
    // ── Impianti ─────────────────────────────────────────────────────────────
    ["impianto elettrico", 65],
    ["impianto idraulico", 75],
    ["impianto riscaldamento", 3200],
    ["riscaldamento", 3200],
    ["caldaia", 2400],
    ["termosifoni", 90],
    ["elettrico", 65],
    ["idraulico", 75],
    // ── Muratura ─────────────────────────────────────────────────────────────
    ["mattoni uni", 65],
    ["mattoni semipieni", 65],
    ["mattoni", 60],
    ["muratura", 85],
    ["messa in sicurezza", 120],
    // ── Generico ─────────────────────────────────────────────────────────────
    ["opere", 65],
    ["lavori", 60],
    ["servizi", 55],
  ];

  // Find the keyword that appears EARLIEST in the description (earliest char position wins)
  let bestPrice: number | null = null;
  let bestPos = Infinity;

  for (const [key, price] of keywordPrices) {
    const pos = desc.indexOf(key);
    if (pos !== -1 && pos < bestPos) {
      bestPos = pos;
      bestPrice = price;
    }
  }

  if (bestPrice !== null) return bestPrice;

  // Category-based fallback
  if (cat.includes("demoliz")) return 45;
  if (cat.includes("costruz")) return 70;
  if (cat.includes("impiant")) return 450;
  if (cat.includes("finitur")) return 55;
  if (cat.includes("vernic")) return 400;
  if (cat.includes("falegn")) return 120;
  if (cat.includes("infiss")) return 1300;
  if (cat.includes("strutture")) return 150;
  if (cat.includes("muratura")) return 250;

  // Unit-based fallback
  if (unit === "mq" || unit === "m2") return 70;
  if (unit === "ml" || unit === "m") return 38;
  if (unit === "mc" || unit === "m3") return 65;
  if (unit === "n." || unit === "n" || unit === "nr") return 900;
  if (unit === "cpo" || unit === "corpo" || unit === "cad." || unit === "cad") return 1200;
  if (unit === "kg") return 5;
  if (unit === "ore" || unit === "h" || unit === "hh") return 55;
  if (unit === "a.c." || unit === "a.c" || unit === "ac") return 2500;

  return 80;
}

;
export default router;
