// MOTORE-2 (docs/PIANO-AZIONE.md riga 92) — da dove viene il prezzo di ogni voce, per l'editor.
//
// MOTORE-1 scrive la fonte di ogni prezzo nell'originale del preventivo (quote_ai_originals), non
// nel preventivo: quotes.capitoli è quello che finisce nel PDF e nella pagina del cliente, e lì la
// fonte non deve arrivare mai. Qui le voci di adesso si abbinano a quelle proposte (stessa regola
// di DATI-1, matchLines) e ognuna dice una cosa sola: il prezzo viene dal listino, dai preventivi
// dell'impresa, dal prezzario, da una stima dell'IA, oppure l'impresa l'ha cambiato o scritto.
// Gli avvisi (quantità oltre misura, euro al metro quadro) si ricalcolano sulle voci di adesso:
// quelli salvati alla generazione valgono solo finché nessuno ha toccato il preventivo.
import { db, quoteAiOriginalsTable, type AiOriginalChapter, type AiOriginalContext, type AiOriginalLine, type QuoteChapter } from "@workspace/db";
import { desc, eq } from "drizzle-orm";
import { flattenLines, matchLines } from "./priceCapture.js";
import { checkQuote } from "./engine/checks.js";

/**
 * Cosa dice l'editor di un prezzo:
 *   listino, storico, zona, prezzario, documento, dettato   la fonte da cui il motore l'ha preso
 *   ia          nessuna fonte: è una stima, da guardare
 *   totale      piegato per arrivare al totale chiesto dall'impresa
 *   modificato  proposto dal sistema e poi cambiato dall'impresa
 *   manuale     la voce l'ha aggiunta l'impresa
 */
type LineSourceKind = "dettato" | "listino" | "storico" | "zona" | "prezzario" | "documento" | "ia" | "totale" | "modificato" | "manuale";

type LineSource = {
  /** Posizione della voce in quotes.capitoli. */
  ci: number;
  vi: number;
  kind: LineSourceKind;
  /** La riga della fonte, come si legge: «Listino: Posa piastrelle», «Prezzario Toscana 2027: …». */
  label: string | null;
  /** Il prezzo proposto, quando l'impresa l'ha cambiato. */
  proposedUnitPrice: number | null;
  /** Da controllare: una stima, o una voce del riferimento solo simile. */
  check: boolean;
};

type SourceWarning = { code: string; text: string; ci: number | null; vi: number | null };

export type QuotePriceSources = {
  /** Falso per i preventivi scritti a mano, importati o generati prima di MOTORE-1: non c'è niente da dire. */
  available: boolean;
  lines: LineSource[];
  counts: Partial<Record<LineSourceKind, number>>;
  toCheck: number;
  warnings: SourceWarning[];
};

const EMPTY: QuotePriceSources = { available: false, lines: [], counts: {}, toCheck: 0, warnings: [] };

const samePrice = (a: number, b: number) => Math.abs(a - b) < 0.005;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** L'unità sconosciuta serve a chi guarda i dati: all'impresa, che l'ha scelta, non dice niente. */
const HIDDEN_WARNINGS = new Set(["unita_sconosciuta"]);

const text = (v: unknown) => (typeof v === "string" ? v : "");
const amount = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

/** I preventivi vecchi hanno voci a metà (una descrizione che manca, un numero scritto come testo): i controlli vogliono campi interi. */
function tidy(capitoli: QuoteChapter[]): QuoteChapter[] {
  return capitoli.map((c) => ({
    lettera: text(c?.lettera), titolo: text(c?.titolo), osservazione: text(c?.osservazione), subtotale: amount(c?.subtotale),
    voci: (Array.isArray(c?.voci) ? c.voci : []).map((v) => ({ descrizione: text(v?.descrizione), um: text(v?.um), quantita: amount(v?.quantita), prezzoUnitario: amount(v?.prezzoUnitario), totale: amount(v?.totale) })),
  }));
}

function proposedSource(o: AiOriginalLine): Pick<LineSource, "kind" | "label" | "check"> | null {
  if (!o.fonte) return null;
  if (o.scalato) return { kind: "totale", label: null, check: false };
  if (o.fonte === "ia" || o.fonte === "stima") return { kind: "ia", label: null, check: true };
  return { kind: o.fonte, label: o.riferimento?.trim() || null, check: o.daControllare === true };
}

/**
 * Puro. `original` è l'ultima proposta del sistema per il preventivo, `capitoli` le voci di adesso.
 * Una voce senza prezzo non ha una fonte: la segnala l'avviso «non ha un prezzo».
 */
export function quotePriceSources(p: { capitoli: QuoteChapter[]; subtotale: number; requestText: string; original: { capitoli: AiOriginalChapter[]; context: AiOriginalContext | null } | null }): QuotePriceSources {
  const original = p.original;
  if (!original || !original.capitoli.some((c) => c.voci?.some((v) => v.fonte))) return EMPTY;

  const final = flattenLines(p.capitoli);
  const proposed = flattenLines(original.capitoli);
  const match = matchLines(final, proposed);
  const counts: Partial<Record<LineSourceKind, number>> = {};
  let toCheck = 0;
  const lines: LineSource[] = [];
  final.forEach((f, i) => {
    const at = match[i];
    const o = at === null || at === undefined ? null : proposed[at]!;
    const line = o ? original.capitoli[o.chapterIndex]?.voci?.[o.lineIndex] : undefined;
    let source: Pick<LineSource, "kind" | "label" | "check" | "proposedUnitPrice">;
    if (!o || !line) source = { kind: "manuale", label: null, check: false, proposedUnitPrice: null };
    else if (!samePrice(f.unitPrice, o.unitPrice)) source = { kind: "modificato", label: null, check: false, proposedUnitPrice: round2(o.unitPrice) };
    else {
      const s = proposedSource(line);
      // Una voce dell'originale senza fonte (computo di prima, originale a metà): meglio tacere che inventare.
      if (!s) return;
      source = { ...s, proposedUnitPrice: null };
    }
    counts[source.kind] = (counts[source.kind] ?? 0) + 1;
    if (source.check) toCheck++;
    lines.push({ ci: f.chapterIndex, vi: f.lineIndex, ...source });
  });

  const warnings: SourceWarning[] = checkQuote({ capitoli: tidy(p.capitoli), subtotale: p.subtotale, requestText: p.requestText })
    .filter((w) => !HIDDEN_WARNINGS.has(w.codice))
    .map((w) => ({ code: w.codice, text: w.testo, ci: w.capitolo ?? null, vi: w.voce ?? null }));
  // «Il totale chiesto era…» lo sa solo la generazione: vale finché l'imponibile è ancora quello.
  const proposedSubtotal = round2(original.capitoli.reduce((s, c) => s + (Number(c.subtotale) || 0), 0));
  if (samePrice(proposedSubtotal, round2(p.subtotale))) {
    for (const w of original.context?.avvisi ?? []) if (w.codice === "totale_chiesto") warnings.unshift({ code: w.codice, text: w.testo, ci: null, vi: null });
  }
  return { available: true, lines, counts, toCheck, warnings };
}

/** Le fonti dei prezzi di un preventivo, dall'ultima proposta salvata. */
export async function loadQuotePriceSources(quote: { id: string; capitoli: unknown; subtotale: string | number; rawInput: string | null }): Promise<QuotePriceSources> {
  const [original] = await db
    .select({ capitoli: quoteAiOriginalsTable.capitoli, context: quoteAiOriginalsTable.context })
    .from(quoteAiOriginalsTable)
    .where(eq(quoteAiOriginalsTable.quoteId, quote.id))
    .orderBy(desc(quoteAiOriginalsTable.createdAt))
    .limit(1);
  if (!original) return EMPTY;
  return quotePriceSources({
    capitoli: (Array.isArray(quote.capitoli) ? quote.capitoli : []) as QuoteChapter[],
    subtotale: Number(quote.subtotale) || 0,
    requestText: quote.rawInput ?? "",
    original: { capitoli: Array.isArray(original.capitoli) ? original.capitoli : [], context: original.context ?? null },
  });
}
