import {
  pgTable,
  text,
  uuid,
  timestamp,
  numeric,
  jsonb,
  boolean,
  integer,
  index,
  uniqueIndex,
  customType,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { randomUUID } from "crypto";
import { QUOTE_DEFAULT_TITLE, currentQuoteTitle } from "@workspace/config";
import { clientsTable } from "./clients";
import type { PaymentSchedule } from "./payment-schedule";
import { quoteIncentivesDataSchema } from "./incentives";

/**
 * Il titolo del documento (`titolo_preventivo_riga1`): una colonna di testo che in lettura e in scrittura
 * passa da `currentQuoteTitle`. I preventivi salvati col titolo di fabbrica di ieri («Analisi Economica e
 * Computo Metrico Prezzato») si leggono «Preventivo» in ogni punto dell'app — foglio, elenchi, PDF, app sul
 * telefono, pagina del cliente — senza riscrivere una riga, e nessun percorso può più scriverlo.
 */
const quoteTitle = customType<{ data: string; driverData: string }>({
  dataType: () => "text",
  fromDriver: (value) => currentQuoteTitle(value),
  toDriver: (value) => currentQuoteTitle(value),
});

export const quoteItemSchema = z.object({
  descrizione: z.string(),
  quantita: z.number(),
  unita: z.string(),
  prezzoUnitario: z.number(),
  totale: z.number(),
});

// Chiavi v2 (city/postalCode/province/businessNumber) + chiavi v1 ancora presenti
// nei preventivi storici in produzione (citta/cap/provincia/codiceFiscale) e
// scritte da v1 fino al cutover: chi legge usa `readQuoteClientData` che le
// riconcilia; chi scrive usa le chiavi v2 (V2-4, regola §1.3 colonne v1 preservate).
export const quoteClientDataSchema = z.object({
  nome: z.string(),
  indirizzo: z.string(),
  email: z.string().optional(),
  phone: z.string().optional(),
  businessNumber: z.string().optional(),
  partitaIva: z.string().optional(),
  city: z.string().optional(),
  postalCode: z.string().optional(),
  province: z.string().optional(),
  // ── chiavi v1 (sola lettura) ──
  codiceFiscale: z.string().optional(),
  citta: z.string().optional(),
  cap: z.string().optional(),
  provincia: z.string().optional(),
  incentivesData: quoteIncentivesDataSchema.optional(),
});

/**
 * Vista riconciliata del blocco cliente di un preventivo: le chiavi v2 hanno la
 * precedenza, le chiavi v1 fanno da fallback. Non scrive mai sul DB.
 */
export function readQuoteClientData(raw: QuoteClientData | null | undefined): QuoteClientData {
  const cd = raw ?? { nome: "", indirizzo: "" };
  return {
    ...cd,
    businessNumber: cd.businessNumber || cd.codiceFiscale || undefined,
    city: cd.city || cd.citta || undefined,
    postalCode: cd.postalCode || cd.cap || undefined,
    province: cd.province || cd.provincia || undefined,
  };
}

export const quoteChapterItemSchema = z.object({
  descrizione: z.string(),
  um: z.string(),
  quantita: z.number(),
  prezzoUnitario: z.number(),
  totale: z.number(),
});

export const quoteChapterSchema = z.object({
  lettera: z.string(),
  titolo: z.string(),
  voci: z.array(quoteChapterItemSchema),
  subtotale: z.number(),
  osservazione: z.string().optional(),
});

export const quoteDiscountSchema = z.object({
  percentuale: z.number(),
  importoScontato: z.number(),
});

export const quoteCompanySnapshotSchema = z.object({
  companyName: z.string(),
  vatNumber: z.string().optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  logoUrl: z.string().optional(),
});

export type QuoteItem = z.infer<typeof quoteItemSchema>;
export type QuoteClientData = z.infer<typeof quoteClientDataSchema>;
export type QuoteChapterItem = z.infer<typeof quoteChapterItemSchema>;
export type QuoteChapter = z.infer<typeof quoteChapterSchema>;
export type QuoteDiscount = z.infer<typeof quoteDiscountSchema>;
export type QuoteCompanySnapshot = z.infer<typeof quoteCompanySnapshotSchema>;

export const quotesTable = pgTable("quotes", {
  id: uuid("id").defaultRandom().primaryKey(),
  /** Set when the quote PDF is first emailed to the client — drives Phase 21's follow-up reminder sequence. */
  sentAt: timestamp("sent_at", { withTimezone: true }),
  /** TEAM-1: chi della squadra l'ha inviato per primo (auth_user.id). Solo da 2026-10-01 in poi; prima, nessuno. */
  sentByUserId: text("sent_by_user_id"),
  /** How many follow-up sequence steps have fired; 0 = none sent yet. Mirrors leadsTable's pattern. */
  followUpStage: integer("follow_up_stage").notNull().default(0),
  nextFollowUpAt: timestamp("next_follow_up_at", { withTimezone: true }),
  /** Opaque token for the follow-up unsubscribe link — never the quote id, so the link can't enumerate quotes. */
  unsubscribeToken: text("unsubscribe_token").notNull().$defaultFn(() => randomUUID()),
  unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
  userId: text("user_id").notNull(),
  /** Linked client record (Phase 0). Null only for legacy rows that could not be matched. */
  clientId: uuid("client_id").references(() => clientsTable.id, { onDelete: "set null" }),
  /** Province the work is performed in (drives tax + contract template). */
  province: text("province"),
  /** DATI-1: il comune dove si fa il lavoro, solo quando l'impresa lo scrive («Dove si fa il lavoro?»). Vuoto = non detto: il luogo si ricava dal cliente o dalla sede. */
  jobCity: text("job_city"),
  /** Structured payment schedule; null means "derive from condizioniPagamento". */
  paymentSchedule: jsonb("payment_schedule").$type<PaymentSchedule | null>(),
  clientData: jsonb("client_data").$type<QuoteClientData>().notNull().default({ nome: "", indirizzo: "" }),
  descrizioneGenerale: text("descrizione_generale").notNull().default(""),
  items: jsonb("items").$type<QuoteItem[]>().notNull().default([]),
  capitoli: jsonb("capitoli").$type<QuoteChapter[]>().default([]),
  sconto: jsonb("sconto").$type<QuoteDiscount | null>(),
  condizioniPagamento: text("condizioni_pagamento").array().default([]),
  titoloPreventivoRiga1: quoteTitle("titolo_preventivo_riga1").default(QUOTE_DEFAULT_TITLE),
  titoloPreventivoRiga2: text("titolo_preventivo_riga2").default(""),
  numeroPreventivoData: text("numero_preventivo_data").default(""),
  companySnapshot: jsonb("company_snapshot").$type<QuoteCompanySnapshot | null>(),
  subtotale: numeric("subtotale", { precision: 10, scale: 2 }).notNull().default("0"),
  ivaPercentuale: numeric("iva_percentuale", { precision: 6, scale: 3 }).notNull().default("22"),
  ivaValore: numeric("iva_valore", { precision: 10, scale: 2 }).notNull().default("0"),
  totale: numeric("totale", { precision: 10, scale: 2 }).notNull().default("0"),
  note: text("note").notNull().default("Preventivo valido 30 giorni"),
  status: text("status", { enum: ["draft", "unlocked", "pending_payment", "accepted"] }).notNull().default("draft"),
  pdfUrl: text("pdf_url"),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  acceptedByName: text("accepted_by_name"),
  acceptedIp: text("accepted_ip"),
  /** Which variant the client accepted, when the quote has Good/Better/Best variants (Phase 22). Null for single-price quotes or before acceptance. */
  acceptedVariantId: uuid("accepted_variant_id"),
  rawInput: text("raw_input").notNull().default(""),
  stripeSessionId: text("stripe_session_id"),
  unlockedWithPlan: text("unlocked_with_plan"),
  capitolatoPro: boolean("capitolato_pro").notNull().default(false),
  capitolatoPdfUrl: text("capitolato_pdf_url"),
  templateId: text("template_id").default("standard"),
  pdfDownloadedAt: timestamp("pdf_downloaded_at", { withTimezone: true }),
  source: text("source").default("web"),
  promptTokens: integer("prompt_tokens"),
  completionTokens: integer("completion_tokens"),
  totalTokens: integer("total_tokens"),
  modelUsed: text("model_used"),
  apiCost: numeric("api_cost", { precision: 10, scale: 6 }),
  /** Phase 47: soft-archive. Set when moved to the Archive view; excluded from list endpoints while set. */
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  archivedByName: text("archived_by_name"),
  /** POCKET-2: quando il cliente ha aperto la pagina del preventivo la prima volta (la campanella "ha aperto il preventivo" ne tiene il segno, qui il momento). */
  firstViewedAt: timestamp("first_viewed_at", { withTimezone: true }),
  /** POCKET-2: quando il cliente ha rifiutato dalla sua pagina, e il motivo (facoltativo). Si azzera quando il preventivo è inviato di nuovo. */
  declinedAt: timestamp("declined_at", { withTimezone: true }),
  declinedReason: text("declined_reason"),
  /** POCKET-2: "Non incluso" — cosa il prezzo non copre, una riga breve ciascuna (pagina del cliente e PDF). */
  exclusions: text("exclusions").array().notNull().default([]),
  /** POCKET-2: la versione che vede il cliente (1, 2, …). Un preventivo inviato e poi modificato diventa la successiva; la vecchia resta in quote_versions. */
  version: integer("version").notNull().default(1),
  /** Vero dalla prima modifica di un preventivo inviato fino al nuovo invio: le modifiche successive vanno nella stessa nuova versione. */
  revisionOpen: boolean("revision_open").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  index("quotes_followup_due_idx").on(t.status, t.nextFollowUpAt),
  uniqueIndex("quotes_unsubscribe_token_idx").on(t.unsubscribeToken),
  index("quotes_archived_idx").on(t.userId, t.archivedAt),
]);

export const quoteAttachmentsTable = pgTable("quote_attachments", {
  id: uuid("id").defaultRandom().primaryKey(),
  quoteId: uuid("quote_id").notNull().references(() => quotesTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  fileName: text("file_name").notNull(),
  mimeType: text("mime_type").notNull(),
  fileUrl: text("file_url").notNull(),
  fileSize: numeric("file_size", { precision: 15, scale: 0 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Phase 22 — Good/Better/Best tiered quotes. A quote gets 0-3 variant rows; when
 * exactly one (or zero) exist, every downstream code path (PDF, contracts, invoices)
 * keeps reading quotesTable.items/capitoli/totale unchanged. When a customer accepts
 * a specific variant, its pricing fields are copied onto the parent quotesTable row
 * before the accept flow fires, so no downstream consumer needs to know variants exist.
 */
export const quoteVariantsTable = pgTable("quote_variants", {
  id: uuid("id").defaultRandom().primaryKey(),
  quoteId: uuid("quote_id").notNull().references(() => quotesTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  /** Freeform label, typically "Good" / "Better" / "Best" but not constrained to those three. */
  label: text("label").notNull().default(""),
  description: text("description").notNull().default(""),
  /** POCKET-2: l'opzione che l'impresa consiglia (al massimo una per preventivo). */
  recommended: boolean("recommended").notNull().default(false),
  /** Display order, 0-based. */
  position: integer("position").notNull().default(0),
  items: jsonb("items").$type<QuoteItem[]>().notNull().default([]),
  capitoli: jsonb("capitoli").$type<QuoteChapter[]>().default([]),
  sconto: jsonb("sconto").$type<QuoteDiscount | null>(),
  condizioniPagamento: text("condizioni_pagamento").array().default([]),
  subtotale: numeric("subtotale", { precision: 10, scale: 2 }).notNull().default("0"),
  ivaPercentuale: numeric("iva_percentuale", { precision: 6, scale: 3 }).notNull().default("22"),
  ivaValore: numeric("iva_valore", { precision: 10, scale: 2 }).notNull().default("0"),
  totale: numeric("totale", { precision: 10, scale: 2 }).notNull().default("0"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  index("quote_variants_quote_id_idx").on(t.quoteId),
]);

export const insertQuoteSchema = createInsertSchema(quotesTable, { titoloPreventivoRiga1: z.string().nullish() }).omit({
  id: true,
  unsubscribeToken: true,
  createdAt: true,
  updatedAt: true,
});

export const insertQuoteVariantSchema = createInsertSchema(quoteVariantsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertQuote = z.infer<typeof insertQuoteSchema>;
export type Quote = typeof quotesTable.$inferSelect;
export type QuoteAttachment = typeof quoteAttachmentsTable.$inferSelect;
export type InsertQuoteVariant = z.infer<typeof insertQuoteVariantSchema>;
export type QuoteVariant = typeof quoteVariantsTable.$inferSelect;

/**
 * POCKET-2: com'era un preventivo prima che una versione già inviata fosse modificata. Una riga per versione
 * sostituita; la riga viva in quotes è sempre la più nuova. snapshot tiene i campi che il cliente poteva vedere.
 */
export const quoteVersionsTable = pgTable("quote_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  quoteId: uuid("quote_id").notNull().references(() => quotesTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  version: integer("version").notNull(),
  total: numeric("total", { precision: 12, scale: 2 }).notNull().default("0"),
  snapshot: jsonb("snapshot").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("quote_versions_quote_idx").on(t.quoteId, t.version),
]);
