// DATI-1 (docs/PIANO-AZIONE.md riga 89) — cattura dei prezzi.
//
// Due cose, tutte e due fuori dal percorso dell'utente (un errore qui non ferma mai un preventivo):
//   1. alla generazione, una copia di quello che ha proposto il sistema (quote_ai_originals).
//      quotes.capitoli si sovrascrive a ogni salvataggio: senza la copia, un prezzo scritto
//      dall'impresa non si distingue più da uno proposto dall'IA;
//   2. quando il preventivo arriva al cliente, una riga per voce con il prezzo finale e da dove
//      viene (price_observations): scritto dall'impresa, proposta corretta, proposta lasciata
//      com'era, listino, documento, importato.
// Le righe sono un dato derivato: si cancellano e si riscrivono ogni volta. Le rotte chiamano
// recordQuotePrices dopo invio, PDF, accettazione e rifiuto; il giro del cron
// (runPriceObservationMaintenance) recupera quello che è sfuggito e i preventivi di prima.
//
// Qui non c'è nessuna lettura fra imprese: ogni riga porta lo user_id di chi l'ha scritta e nessuna
// rotta la espone. L'uso dei dati di zona lo decide D30 (DATI-2, riga 93).
import {
  db, quotesTable, quoteAiOriginalsTable, priceObservationsTable, priceCatalogItemsTable, businessProfilesTable,
  readQuoteClientData, normalizeProvince, regioneDiProvincia,
  type QuoteChapter, type QuoteClientData, type QuoteItem,
  type AiOriginalKind, type AiOriginalContext, type AiOriginalChapter, type PriceOrigin, type PriceOutcome, type PriceSource, type PlaceSource, type SizeBand,
  PRICE_SOURCES,
} from "@workspace/db";
import { desc, eq, sql } from "drizzle-orm";
import { nameTokens, matchScore, normalizeUnit } from "./priceCheck.js";
import { logger } from "../lib/logger.js";

/** Quanto devono coincidere due descrizioni per essere la stessa voce (come nel controllo prezzi). */
const MIN_MATCH_SCORE = 0.6;
/** Il prezzo del listino è «lo stesso» entro mezzo punto percentuale (arrotondamenti). */
const CATALOG_TOLERANCE = 0.005;

// ── Pezzi puri ───────────────────────────────────────────────────────────────

/** Una voce con un prezzo, con la sua posizione nel preventivo. */
export type FlatLine = {
  chapterIndex: number;
  lineIndex: number;
  chapterTitle: string;
  description: string;
  unitRaw: string;
  /** Unità portata a una forma sola; "" se non si riconosce. */
  unit: string;
  quantity: number;
  unitPrice: number;
  /** MOTORE-1, solo nelle voci di un originale: da dove il motore ha preso il prezzo. */
  source?: PriceSource;
  /** Il prezzo è stato piegato per arrivare a un totale chiesto. */
  scaled?: boolean;
};

const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string => (typeof v === "string" ? v : "");

/**
 * Le voci con un prezzo maggiore di zero, nell'ordine del preventivo. I preventivi importati
 * tengono le righe in `items` e non in `capitoli`: si leggono quelle quando i capitoli non ne hanno.
 * Il giro del cron sceglie i preventivi con la stessa regola (prezzoUnitario > 0): tenerle uguali.
 */
export function flattenLines(capitoli: unknown, items?: unknown): FlatLine[] {
  const out: FlatLine[] = [];
  if (Array.isArray(capitoli)) {
    capitoli.forEach((cap: Partial<QuoteChapter> | null, chapterIndex) => {
      const voci = Array.isArray(cap?.voci) ? cap.voci : [];
      voci.forEach((v, lineIndex) => {
        const unitPrice = num(v?.prezzoUnitario);
        if (!(unitPrice > 0)) return;
        const unitRaw = str(v?.um).trim();
        const fonte = (v as { fonte?: unknown } | null)?.fonte;
        const source = (PRICE_SOURCES as readonly unknown[]).includes(fonte) ? (fonte as PriceSource) : undefined;
        out.push({
          chapterIndex, lineIndex, chapterTitle: str(cap?.titolo).trim(), description: str(v?.descrizione).trim(), unitRaw, unit: normalizeUnit(unitRaw), quantity: num(v?.quantita), unitPrice,
          ...(source ? { source } : null), ...((v as { scalato?: unknown } | null)?.scalato === true ? { scaled: true } : null),
        });
      });
    });
  }
  if (out.length > 0 || !Array.isArray(items)) return out;
  (items as Partial<QuoteItem>[]).forEach((it, lineIndex) => {
    const unitPrice = num(it?.prezzoUnitario);
    if (!(unitPrice > 0)) return;
    const unitRaw = str(it?.unita).trim();
    out.push({ chapterIndex: 0, lineIndex, chapterTitle: "", description: str(it?.descrizione).trim(), unitRaw, unit: normalizeUnit(unitRaw), quantity: num(it?.quantita), unitPrice });
  });
  return out;
}

const sameText = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const samePrice = (a: number, b: number) => Math.abs(a - b) < 0.005;
/** Un'unità non riconosciuta non blocca mai l'abbinamento. */
const unitsCompatible = (a: string, b: string) => !a || !b || a === b;

/** A parità di tutto il resto vince la voce rimasta al suo posto, poi quella con lo stesso prezzo. */
function positionScore(f: FlatLine, o: FlatLine): number {
  return (o.chapterIndex === f.chapterIndex && o.lineIndex === f.lineIndex ? 4 : 0) + (samePrice(o.unitPrice, f.unitPrice) ? 2 : 0) + (o.chapterIndex === f.chapterIndex ? 1 : 0);
}

/**
 * Per ogni voce finale, quale voce dell'originale era (indice), o null se l'impresa l'ha aggiunta.
 * Tre passate, ognuna sulle voci rimaste libere:
 *   1. stessa descrizione;
 *   2. descrizione simile e stessa unità (le migliori coppie per prime);
 *   3. stessa unità e stesso prezzo: è la voce di prima a cui è stato cambiato il nome.
 * La terza sbaglia semmai verso «proposta lasciata com'era», mai verso «scritto dall'impresa»:
 * un prezzo dell'IA contato come scritto a mano sarebbe l'errore peggiore.
 */
export function matchLines(final: FlatLine[], original: FlatLine[]): (number | null)[] {
  const match: (number | null)[] = final.map(() => null);
  const used = original.map(() => false);
  const take = (i: number, j: number) => { match[i] = j; used[j] = true; };
  const bestFree = (f: FlatLine, ok: (o: FlatLine, j: number) => boolean): number => {
    let best = -1, bestScore = -1;
    original.forEach((o, j) => {
      if (used[j] || !ok(o, j)) return;
      const s = positionScore(f, o);
      if (s > bestScore) { best = j; bestScore = s; }
    });
    return best;
  };

  const originalText = original.map((o) => sameText(o.description));
  final.forEach((f, i) => {
    const key = sameText(f.description);
    if (!key) return;
    const j = bestFree(f, (o, k) => originalText[k] === key && unitsCompatible(f.unit, o.unit));
    if (j >= 0) take(i, j);
  });

  const originalTokens = original.map((o) => nameTokens(o.description));
  const pairs: { i: number; j: number; score: number; pos: number }[] = [];
  final.forEach((f, i) => {
    if (match[i] !== null) return;
    const tokens = nameTokens(f.description);
    if (tokens.size === 0) return;
    original.forEach((o, j) => {
      if (used[j] || !unitsCompatible(f.unit, o.unit)) return;
      const score = matchScore(tokens, originalTokens[j]!);
      if (score >= MIN_MATCH_SCORE) pairs.push({ i, j, score, pos: positionScore(f, o) });
    });
  });
  pairs.sort((a, b) => b.score - a.score || b.pos - a.pos || a.i - b.i || a.j - b.j);
  for (const p of pairs) if (match[p.i] === null && !used[p.j]) take(p.i, p.j);

  final.forEach((f, i) => {
    if (match[i] !== null) return;
    const j = bestFree(f, (o) => unitsCompatible(f.unit, o.unit) && samePrice(o.unitPrice, f.unitPrice));
    if (j >= 0) take(i, j);
  });
  return match;
}

/** "1.200,50" → 1200.5; "1.200" → 1200 (in Italia il punto con tre cifre dopo è delle migliaia); "12,5" e "12.5" → 12.5. */
function parseAmount(raw: string): number {
  const s = raw.replace(/[.,]+$/, "");
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) return Number(s.replace(/\./g, "").replace(",", "."));
  if (/^\d+,\d+$/.test(s)) return Number(s.replace(",", "."));
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Gli importi che l'impresa ha scritto o dettato nella richiesta: un numero con «€», «euro» o «eur»
 * accanto. Un numero senza la valuta (una misura, una quantità, un anno) non conta.
 */
export function amountsInRequest(text: string | null | undefined): number[] {
  const out = new Set<number>();
  for (const m of (text ?? "").matchAll(/€\s*(\d[\d.,]*)|(\d[\d.,]*)\s*(?:€|euro\b|eur\b)/gi)) {
    const n = parseAmount(m[1] ?? m[2] ?? "");
    if (n > 0) out.add(Math.round(n * 100) / 100);
  }
  return [...out];
}

export type CatalogPrice = { name: string; unit: string | null; unitPrice: number };

/**
 * Una proposta lasciata com'era: da dove l'aveva presa il motore (MOTORE-1). Senza la fonte
 * (preventivi generati prima) resta la regola di DATI-1: dettata se il prezzo era nella richiesta,
 * altrimenti stima dell'IA. Un prezzo piegato per arrivare a un totale non è più quello della fonte.
 */
function untouchedOrigin(o: FlatLine, dictated: boolean): PriceOrigin {
  if (o.scaled) return "ai";
  switch (o.source) {
    case "dettato": return "dettato";
    case "listino": return "listino";
    case "storico": return "storico";
    case "prezzario": return "prezzario";
    case "zona": return "zona";
    case "documento": return "documento";
    case "ia":
    case "stima": return "ai";
    default: return dictated ? "dettato" : "ai";
  }
}
export type ClassifiedLine = FlatLine & { origin: PriceOrigin; proposedUnitPrice: number | null };

/**
 * Da dove viene il prezzo di ogni voce finale.
 * `withoutOriginal` vale quando del preventivo non c'è nessun originale: "manuale" se è stato
 * compilato a mano, "import" se è un preventivo vecchio importato, "sconosciuta" se è stato
 * generato prima di DATI-1.
 * `dictated` sono gli importi che l'impresa ha messo nella richiesta (amountsInRequest): una voce
 * che l'IA ha scritto con uno di quei prezzi porta il prezzo dell'impresa, non una stima.
 */
export function classifyLines(
  final: FlatLine[],
  original: { kind: AiOriginalKind; lines: FlatLine[] } | null,
  catalog: CatalogPrice[],
  withoutOriginal: Extract<PriceOrigin, "manuale" | "import" | "sconosciuta">,
  dictated: number[] = [],
): ClassifiedLine[] {
  const match = original ? matchLines(final, original.lines) : final.map(() => null);
  const priced = catalog.filter((c) => c.unitPrice > 0).map((c) => ({ tokens: nameTokens(c.name), unit: normalizeUnit(c.unit), unitPrice: c.unitPrice }));
  const wasDictated = (price: number) => dictated.some((d) => samePrice(d, price));
  return final.map((f, i) => {
    const o = match[i] !== null && original ? original.lines[match[i]!]! : null;
    const proposedUnitPrice = o ? o.unitPrice : null;
    const tokens = nameTokens(f.description);
    const fromCatalog = tokens.size > 0 && priced.some((c) =>
      unitsCompatible(f.unit, c.unit) && Math.abs(f.unitPrice - c.unitPrice) <= Math.max(0.01, c.unitPrice * CATALOG_TOLERANCE) && matchScore(tokens, c.tokens) >= MIN_MATCH_SCORE);
    if (fromCatalog) return { ...f, origin: "listino", proposedUnitPrice };
    if (!original) return { ...f, origin: withoutOriginal === "sconosciuta" && wasDictated(f.unitPrice) ? "dettato" : withoutOriginal, proposedUnitPrice: null };
    if (!o) return { ...f, origin: "manuale", proposedUnitPrice: null };
    const untouched = samePrice(f.unitPrice, o.unitPrice);
    // Il prezzo di un documento dell'impresa è già suo: se lo cambia, resta un prezzo scritto da lei.
    // (Una voce del computo senza prezzo l'ha prezzata il motore: segue la regola delle proposte.)
    if (original.kind === "documento" && (!o.source || o.source === "documento")) return { ...f, origin: untouched ? "documento" : "manuale", proposedUnitPrice };
    if (!untouched) return { ...f, origin: "ai_corretta", proposedUnitPrice };
    return { ...f, origin: untouchedOrigin(o, wasDictated(f.unitPrice)), proposedUnitPrice };
  });
}

export type JobPlace = { province: string | null; city: string | null; region: string | null; source: PlaceSource | null };

const cleanCity = (s: string | null | undefined): string | null => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t ? t.slice(0, 80) : null;
};

/** La sigla scritta nell'indirizzo: "Via Roma 1, Seregno (MB)" o "… 20831 Seregno MB". */
function provinceInAddress(address: string | null | undefined): string | null {
  const m = /\(([A-Za-z]{2})\)|\b([A-Z]{2})\s*$/.exec((address ?? "").trim());
  return m ? normalizeProvince(m[1] ?? m[2]) : null;
}

/**
 * Dove si fa il lavoro, e quanto ci si può fidare (`source`):
 *   lavoro      l'impresa l'ha scritto nel preventivo («Dove si fa il lavoro?»);
 *   cliente     dall'indirizzo del cliente: di solito è lì che si lavora;
 *   preventivo  la provincia messa sul preventivo, diversa dalla sede;
 *   impresa     la sede dell'impresa: dice solo la zona in cui lavora.
 */
export function jobPlace(input: {
  jobCity: string | null | undefined;
  quoteProvince: string | null | undefined;
  client: QuoteClientData | null | undefined;
  company: { province: string | null; city: string | null } | null | undefined;
}): JobPlace {
  const place = (province: string | null, city: string | null, source: PlaceSource): JobPlace => ({ province, city, region: regioneDiProvincia(province), source });
  const client = readQuoteClientData(input.client);
  const quoteProvince = normalizeProvince(input.quoteProvince);
  const companyProvince = normalizeProvince(input.company?.province) ?? normalizeProvince(input.company?.city);
  const clientCity = cleanCity(client.city);
  const clientProvince = normalizeProvince(client.province) ?? normalizeProvince(clientCity) ?? provinceInAddress(client.indirizzo);

  const jobCity = cleanCity(input.jobCity);
  // Il nome di un capoluogo dice la provincia da solo e vince sul ripiego messo sul preventivo.
  if (jobCity) return place(normalizeProvince(jobCity) ?? quoteProvince ?? clientProvince ?? companyProvince, jobCity, "lavoro");
  if (clientProvince || clientCity) return place(clientProvince ?? quoteProvince ?? companyProvince, clientCity, "cliente");
  // quotes.province senza altro è quasi sempre il ripiego sulla sede (lib/clients.ts): non vale di più.
  if (quoteProvince && quoteProvince !== companyProvince) return place(quoteProvince, null, "preventivo");
  const companyCity = cleanCity(input.company?.city);
  if (companyProvince || companyCity) return place(companyProvince, companyCity, "impresa");
  return { province: null, city: null, region: null, source: null };
}

/** Fascia dell'imponibile (IVA esclusa). */
export function sizeBand(subtotal: number): SizeBand {
  if (subtotal < 1_000) return "fino_1k";
  if (subtotal < 5_000) return "1k_5k";
  if (subtotal < 20_000) return "5k_20k";
  if (subtotal < 100_000) return "20k_100k";
  return "oltre_100k";
}

type QuoteState = { status: string; sentAt: Date | null; pdfDownloadedAt: Date | null; firstViewedAt: Date | null; acceptedAt: Date | null; declinedAt: Date | null; source: string | null };

/**
 * Com'è finito un preventivo arrivato al cliente; null se non è mai uscito (una bozza non dice
 * niente sui prezzi). «Uscito» vuol dire inviato per email, scaricato in PDF o aperto dal cliente
 * dal link. Lo stato "unlocked" da solo non basta: per chi ha un abbonamento un preventivo è
 * sbloccato appena lo apre, anche se poi non lo manda a nessuno.
 */
export function quoteOutcome(q: QuoteState): PriceOutcome | null {
  if (q.status === "accepted" || q.acceptedAt) return "accettato";
  if (q.declinedAt) return "rifiutato";
  if (q.sentAt || q.pdfDownloadedAt || q.firstViewedAt || q.source === "import") return "inviato";
  return null;
}

// ── Scritture ────────────────────────────────────────────────────────────────

/** Alla generazione: tiene quello che ha proposto il sistema. Non lancia mai. */
export async function saveAiOriginal(p: {
  quoteId: string;
  userId: string;
  kind: AiOriginalKind;
  channel?: string | null;
  model?: string | null;
  context?: AiOriginalContext;
  capitoli: AiOriginalChapter[] | QuoteChapter[] | null | undefined;
}): Promise<void> {
  try {
    const capitoli = Array.isArray(p.capitoli) ? p.capitoli : [];
    if (capitoli.length === 0) return;
    await db.insert(quoteAiOriginalsTable).values({ quoteId: p.quoteId, userId: p.userId, kind: p.kind, channel: p.channel ?? null, model: p.model ?? null, context: p.context ?? null, capitoli });
  } catch (err) {
    logger.error({ err, quoteId: p.quoteId }, "Could not keep the AI original of a quote (DATI-1)");
  }
}

/** Un preventivo duplicato porta con sé l'originale di quello da cui nasce: le voci copiate restano riconoscibili. Non lancia mai. */
export async function copyAiOriginal(fromQuoteId: string, toQuoteId: string): Promise<void> {
  try {
    const [original] = await db.select().from(quoteAiOriginalsTable).where(eq(quoteAiOriginalsTable.quoteId, fromQuoteId)).orderBy(desc(quoteAiOriginalsTable.createdAt)).limit(1);
    if (!original) return;
    await db.insert(quoteAiOriginalsTable).values({ quoteId: toQuoteId, userId: original.userId, kind: original.kind, channel: original.channel, model: original.model, context: original.context, capitoli: original.capitoli });
  } catch (err) {
    logger.error({ err, fromQuoteId, toQuoteId }, "Could not copy the AI original to a duplicated quote (DATI-1)");
  }
}

/**
 * L'IA ha riscritto le descrizioni e basta (capitolato): l'originale prende i nomi nuovi, così le
 * voci restano riconoscibili. `before` e `after` hanno la stessa forma, voce per voce. Non lancia mai.
 */
export async function renameAiOriginalLines(quoteId: string, before: QuoteChapter[], after: QuoteChapter[]): Promise<void> {
  try {
    const [original] = await db.select().from(quoteAiOriginalsTable).where(eq(quoteAiOriginalsTable.quoteId, quoteId)).orderBy(desc(quoteAiOriginalsTable.createdAt)).limit(1);
    if (!original) return;
    const capitoli = structuredClone(original.capitoli);
    const beforeLines = flattenLines(before);
    const originalLines = flattenLines(capitoli);
    const match = matchLines(beforeLines, originalLines);
    let renamed = 0;
    beforeLines.forEach((b, i) => {
      const j = match[i];
      if (j === null || j === undefined) return;
      const next = after[b.chapterIndex]?.voci?.[b.lineIndex]?.descrizione;
      const o = originalLines[j]!;
      const target = capitoli[o.chapterIndex]?.voci?.[o.lineIndex];
      if (typeof next !== "string" || !next.trim() || !target || target.descrizione === next) return;
      target.descrizione = next;
      renamed++;
    });
    if (renamed > 0) await db.update(quoteAiOriginalsTable).set({ capitoli }).where(eq(quoteAiOriginalsTable.id, original.id));
  } catch (err) {
    logger.error({ err, quoteId }, "Could not rename the lines of a quote's AI original (DATI-1)");
  }
}

/**
 * Riscrive le righe dei prezzi di un preventivo arrivato al cliente. Ritorna quante righe ha
 * scritto, o null se il preventivo non c'è, non è mai uscito o è in revisione: modificato dopo
 * l'invio e non ancora rimandato, quindi restano le righe dell'ultima versione inviata. Un sì o un
 * no del cliente chiudono il discorso anche con la revisione aperta. Non lancia mai.
 */
export async function recordQuotePrices(quoteId: string): Promise<number | null> {
  try {
    const [q] = await db
      .select({
        id: quotesTable.id, userId: quotesTable.userId, status: quotesTable.status, sentAt: quotesTable.sentAt, pdfDownloadedAt: quotesTable.pdfDownloadedAt, firstViewedAt: quotesTable.firstViewedAt,
        acceptedAt: quotesTable.acceptedAt, declinedAt: quotesTable.declinedAt, revisionOpen: quotesTable.revisionOpen, source: quotesTable.source,
        rawInput: quotesTable.rawInput, capitoli: quotesTable.capitoli, items: quotesTable.items, subtotale: quotesTable.subtotale,
        province: quotesTable.province, jobCity: quotesTable.jobCity, clientData: quotesTable.clientData, createdAt: quotesTable.createdAt,
      })
      .from(quotesTable)
      .where(eq(quotesTable.id, quoteId));
    if (!q) return null;
    const outcome = quoteOutcome(q);
    if (!outcome || (q.revisionOpen && outcome === "inviato")) return null;

    const lines = flattenLines(q.capitoli, q.items);
    const [[original], catalog, [company]] = await Promise.all([
      db.select({ kind: quoteAiOriginalsTable.kind, capitoli: quoteAiOriginalsTable.capitoli }).from(quoteAiOriginalsTable).where(eq(quoteAiOriginalsTable.quoteId, quoteId)).orderBy(desc(quoteAiOriginalsTable.createdAt)).limit(1),
      db.select({ name: priceCatalogItemsTable.nome, unit: priceCatalogItemsTable.um, unitPrice: priceCatalogItemsTable.prezzoUnitario }).from(priceCatalogItemsTable).where(eq(priceCatalogItemsTable.userId, q.userId)),
      db.select({ province: businessProfilesTable.province, city: businessProfilesTable.city }).from(businessProfilesTable).where(eq(businessProfilesTable.userId, q.userId)),
    ]);

    const withoutOriginal = q.source === "import" ? "import" : (q.rawInput ?? "").startsWith("[Manual quote]") ? "manuale" : "sconosciuta";
    const classified = classifyLines(
      lines,
      original ? { kind: original.kind, lines: flattenLines(original.capitoli) } : null,
      catalog.map((c) => ({ name: c.name, unit: c.unit, unitPrice: Number(c.unitPrice) })),
      withoutOriginal,
      amountsInRequest(q.rawInput),
    );
    const place = jobPlace({ jobCity: q.jobCity, quoteProvince: q.province, client: q.clientData as QuoteClientData | null, company: company ?? null });
    const subtotal = num(q.subtotale);
    const band = sizeBand(subtotal);

    await db.transaction(async (tx) => {
      // Due scritture insieme sullo stesso preventivo (l'invio e il giro del cron) vanno in fila.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"price_observations:" + quoteId}))`);
      await tx.delete(priceObservationsTable).where(eq(priceObservationsTable.quoteId, quoteId));
      if (classified.length === 0) return;
      await tx.insert(priceObservationsTable).values(classified.map((l) => ({
        quoteId, userId: q.userId, chapterIndex: l.chapterIndex, lineIndex: l.lineIndex, chapterTitle: l.chapterTitle.slice(0, 300),
        description: l.description.slice(0, 2000), unit: l.unit.slice(0, 40), unitRaw: l.unitRaw.slice(0, 40),
        quantity: l.quantity.toFixed(3), unitPrice: l.unitPrice.toFixed(4), origin: l.origin,
        proposedUnitPrice: l.proposedUnitPrice === null ? null : l.proposedUnitPrice.toFixed(4), outcome,
        province: place.province, city: place.city, region: place.region, placeSource: place.source,
        quoteSubtotal: subtotal.toFixed(2), sizeBand: band, channel: q.source ?? null, quoteCreatedAt: q.createdAt,
      })));
    });
    return classified.length;
  } catch (err) {
    logger.error({ err, quoteId }, "Could not record the prices of a quote (DATI-1)");
    return null;
  }
}

/**
 * Giro del cron: i preventivi arrivati al cliente che non hanno ancora le righe, o le hanno più
 * vecchie dell'ultima modifica. Copre i cambi di stato che non passano da una rotta con l'aggancio
 * (firma del contratto, il cliente che apre il link) e, al primo giro, tutti i preventivi di prima.
 * La condizione su «uscito» è la stessa di quoteOutcome: tenerle uguali.
 */
export async function runPriceObservationMaintenance(limit = 300, budgetMs = 10_000): Promise<{ quotes: number; lines: number }> {
  const startedAt = Date.now();
  const due = await db.execute<{ id: string }>(sql`
    select q.id from quotes q
    where (q.revision_open = false or q.status = 'accepted' or q.accepted_at is not null or q.declined_at is not null)
      and (q.sent_at is not null or q.pdf_downloaded_at is not null or q.first_viewed_at is not null or q.declined_at is not null or q.accepted_at is not null or q.status = 'accepted' or q.source = 'import')
      and (jsonb_path_exists(coalesce(q.capitoli, '[]'::jsonb), '$[*].voci[*] ? (@.prezzoUnitario > 0)') or jsonb_path_exists(coalesce(q.items, '[]'::jsonb), '$[*] ? (@.prezzoUnitario > 0)'))
      and not exists (select 1 from price_observations o where o.quote_id = q.id and o.observed_at >= q.updated_at)
    order by q.updated_at asc
    limit ${limit}
  `);
  let quotes = 0, lines = 0;
  for (const row of due.rows) {
    if (Date.now() - startedAt > budgetMs) break;
    const n = await recordQuotePrices(row.id);
    if (n !== null) { quotes++; lines += n; }
  }
  return { quotes, lines };
}
