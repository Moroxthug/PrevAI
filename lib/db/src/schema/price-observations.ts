import { pgTable, text, uuid, timestamp, numeric, jsonb, integer, index, uniqueIndex } from "drizzle-orm/pg-core";
import { quotesTable, type QuoteChapter } from "./quotes";

/**
 * DATI-1 (riga 89): chi ha proposto le voci di un preventivo appena generato.
 * "ia" = il modello; "documento" = i prezzi stavano nel computo caricato dall'impresa;
 * "stima" = prezzi fissi per parola chiave (computo senza prezzi).
 */
export const AI_ORIGINAL_KINDS = ["ia", "documento", "stima"] as const;
export type AiOriginalKind = (typeof AI_ORIGINAL_KINDS)[number];

/**
 * MOTORE-1 (riga 90): da dove il motore ha preso il prezzo di una voce proposta. È una scala:
 * vale la prima fonte che ha la voce.
 *   dettato     l'impresa l'ha detto nella richiesta
 *   listino     il listino dell'impresa
 *   storico     quanto l'impresa ha già fatto pagare la stessa voce in preventivi usciti
 *   zona        prezzi di zona (DATI-2: spenti finché D30 non è decisa)
 *   prezzario   il prezzario ufficiale della regione del lavoro
 *   ia          stima del modello: «da controllare»
 *   documento   il computo caricato dall'impresa
 *   stima       tabella fissa per parola chiave (computo senza prezzi): «da controllare»
 */
export const PRICE_SOURCES = ["dettato", "listino", "storico", "zona", "prezzario", "ia", "documento", "stima"] as const;
export type PriceSource = (typeof PRICE_SOURCES)[number];

/** Una voce dell'originale: quella del preventivo più da dove viene il suo prezzo. */
export type AiOriginalLine = QuoteChapter["voci"][number] & {
  fonte?: PriceSource;
  /** La riga della fonte, come leggerla nell'editor: «Listino: Tinteggiatura pareti», «Prezzario Toscana 2027: …». */
  riferimento?: string;
  /** La stima del modello per la stessa voce, quando il prezzo viene da un'altra fonte. */
  prezzoIa?: number;
  /** Nessuna fonte dell'impresa né ufficiale: il prezzo è una stima e va guardato. */
  daControllare?: boolean;
  /** Il prezzo è stato piegato per arrivare al totale chiesto: non è più quello della fonte. */
  scalato?: boolean;
};
export type AiOriginalChapter = Omit<QuoteChapter, "voci"> & { voci: AiOriginalLine[] };

/** Un avviso dei controlli del motore (unità, totali, €/mq). Si mostra all'impresa, mai al cliente. */
export type EngineWarning = { codice: string; testo: string; capitolo?: number; voce?: number };

/** Cosa c'era intorno alla generazione: serve a pesare il dato, non a rifarla. */
export type AiOriginalContext = {
  /** File allegati (PDF, Word, Excel) e foto. */
  documents?: number;
  images?: number;
  /** L'impresa ha chiesto un totale: i prezzi unitari sono piegati per arrivarci, non dicono il mercato. */
  targetTotal?: boolean;
  /** Voci del listino dell'impresa date al modello. */
  catalogItems?: number;
  /** Rigenerazione di un preventivo che esisteva già. */
  regenerated?: boolean;
  /** MOTORE-1: versione del motore che ha prezzato le voci (manca nei preventivi di prima). */
  motore?: number;
  /** Quante voci ha prezzato ogni fonte. */
  fonti?: Partial<Record<PriceSource, number>>;
  /** Quante righe di riferimento aveva il motore per fonte. */
  riferimenti?: { listino: number; storico: number; prezzario: number };
  avvisi?: EngineWarning[];
};

/**
 * DATI-1: voci e prezzi così come li ha proposti il sistema, prima di ogni modifica dell'impresa.
 * Una riga per generazione (la rigenerazione ne aggiunge un'altra): conta la più recente.
 * quotes.capitoli viene sovrascritto a ogni salvataggio, quindi senza questa copia non si sa più
 * quali prezzi ha scritto l'impresa e quali l'IA.
 */
export const quoteAiOriginalsTable = pgTable("quote_ai_originals", {
  id: uuid("id").defaultRandom().primaryKey(),
  quoteId: uuid("quote_id").notNull().references(() => quotesTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  kind: text("kind", { enum: AI_ORIGINAL_KINDS }).notNull(),
  /** Da dove è arrivato: web, whatsapp, assistant, widget (lo stesso valore di quotes.source). */
  channel: text("channel"),
  model: text("model"),
  context: jsonb("context").$type<AiOriginalContext | null>(),
  capitoli: jsonb("capitoli").$type<AiOriginalChapter[]>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("quote_ai_originals_quote_idx").on(t.quoteId, t.createdAt),
  index("quote_ai_originals_user_idx").on(t.userId),
]);

/**
 * Da dove viene il prezzo di una voce arrivata al cliente:
 *   manuale       scritto dall'impresa (nessuna proposta per quella voce, o preventivo compilato a mano)
 *   dettato       l'impresa l'ha detto nella richiesta («posa a 35 euro al metro») e l'IA l'ha riportato
 *   ai_corretta   proposto dal sistema e cambiato dall'impresa (proposed_unit_price tiene la proposta)
 *   ai            stima del modello lasciata com'era
 *   storico       proposto dal motore dai preventivi usciti dell'impresa e lasciato com'era (MOTORE-1)
 *   prezzario     proposto dal motore dal prezzario regionale e lasciato com'era (MOTORE-1)
 *   zona          proposto dal motore dai prezzi di zona e lasciato com'era (DATI-2)
 *   listino       uguale al prezzo della stessa voce nel listino dell'impresa
 *   documento     preso dal computo caricato dall'impresa e lasciato com'era
 *   import        preventivo vecchio importato
 *   sconosciuta   preventivo generato prima di DATI-1: l'originale non c'è
 */
export const PRICE_ORIGINS = ["manuale", "dettato", "ai_corretta", "ai", "storico", "prezzario", "zona", "listino", "documento", "import", "sconosciuta"] as const;
export type PriceOrigin = (typeof PRICE_ORIGINS)[number];

/** Com'è finito il preventivo. "inviato" = uscito e ancora senza risposta: mandato per email, scaricato in PDF o aperto dal cliente dal link. */
export const PRICE_OUTCOMES = ["inviato", "accettato", "rifiutato"] as const;
export type PriceOutcome = (typeof PRICE_OUTCOMES)[number];

/** Da dove si sa il luogo: scritto per il lavoro, dall'indirizzo del cliente, dalla provincia del preventivo, dalla sede dell'impresa. */
export const PLACE_SOURCES = ["lavoro", "cliente", "preventivo", "impresa"] as const;
export type PlaceSource = (typeof PLACE_SOURCES)[number];

export const SIZE_BANDS = ["fino_1k", "1k_5k", "5k_20k", "20k_100k", "oltre_100k"] as const;
export type SizeBand = (typeof SIZE_BANDS)[number];

/**
 * DATI-1: una riga per voce di ogni preventivo arrivato al cliente. Dato derivato da quotes e
 * quote_ai_originals: si cancella e si riscrive a ogni cambio di stato (quotes/priceCapture.ts).
 * Appartiene all'impresa (user_id) e nessun'altra lo legge: l'uso fra imprese lo decide D30.
 */
export const priceObservationsTable = pgTable("price_observations", {
  id: uuid("id").defaultRandom().primaryKey(),
  quoteId: uuid("quote_id").notNull().references(() => quotesTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  chapterIndex: integer("chapter_index").notNull(),
  lineIndex: integer("line_index").notNull(),
  chapterTitle: text("chapter_title").notNull().default(""),
  description: text("description").notNull().default(""),
  /** Unità portata a una forma sola (mq, ml, cad, corpo, h…); "corpo" non ha un prezzo unitario confrontabile. */
  unit: text("unit").notNull().default(""),
  unitRaw: text("unit_raw").notNull().default(""),
  quantity: numeric("quantity", { precision: 14, scale: 3 }).notNull().default("0"),
  unitPrice: numeric("unit_price", { precision: 14, scale: 4 }).notNull(),
  origin: text("origin", { enum: PRICE_ORIGINS }).notNull(),
  /** Il prezzo che il sistema aveva proposto per questa voce, quando si sa. */
  proposedUnitPrice: numeric("proposed_unit_price", { precision: 14, scale: 4 }),
  outcome: text("outcome", { enum: PRICE_OUTCOMES }).notNull(),
  /** Sigla della provincia, comune e regione del lavoro; da dove si sanno. */
  province: text("province"),
  city: text("city"),
  region: text("region"),
  placeSource: text("place_source", { enum: PLACE_SOURCES }),
  /** Imponibile del preventivo (IVA esclusa, prima dello sconto) e la sua fascia. */
  quoteSubtotal: numeric("quote_subtotal", { precision: 14, scale: 2 }).notNull().default("0"),
  sizeBand: text("size_band", { enum: SIZE_BANDS }).notNull(),
  channel: text("channel"),
  quoteCreatedAt: timestamp("quote_created_at", { withTimezone: true }).notNull(),
  observedAt: timestamp("observed_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("price_observations_line_idx").on(t.quoteId, t.chapterIndex, t.lineIndex),
  index("price_observations_user_idx").on(t.userId),
  index("price_observations_zone_idx").on(t.province, t.unit),
]);

export type QuoteAiOriginal = typeof quoteAiOriginalsTable.$inferSelect;
export type PriceObservation = typeof priceObservationsTable.$inferSelect;
