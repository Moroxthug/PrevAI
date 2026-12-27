// MOTORE-1 (docs/PIANO-AZIONE.md riga 90) — il montaggio del preventivo: dai capitoli scritti dal
// modello (o dal computo dell'impresa) al preventivo prezzato, con l'originale che dice da dove
// viene ogni prezzo. Tutto puro: niente modello e niente database, così si prova da solo.
import type { QuoteChapter, QuoteClientData, QuoteDiscount, AiOriginalChapter, AiOriginalContext, AiOriginalLine, EngineWarning, PriceSource } from "@workspace/db";
import type { Logger } from "pino";
import { stripLocationPlaceholder } from "../titles.js";
import { amountsInRequest, type JobPlace } from "../priceCapture.js";
import { normalizeUnit } from "../priceCheck.js";
import { checkQuote, cleanDescription, computeTotals, displayUnit, retotal, scaleToTarget, type Totals } from "./checks.js";
import { resolveLinePrice, type PriceRef } from "./prices.js";
import { toNumber, type AiQuote } from "./schema.js";
import { QUOTE_DEFAULT_TITLE, currentQuoteTitle } from "@workspace/config";

/** Versione del motore, scritta nell'originale di ogni preventivo generato. */
const ENGINE_VERSION = 1;

/** Nota di chiusura quando il modello non la scrive. */
const DEFAULT_QUOTE_NOTE =
  "Preventivo valido 30 giorni dalla data di emissione. Sono esclusi pratiche edilizie e autorizzazioni, imprevisti dietro pareti e pavimenti esistenti e ogni lavorazione non espressamente elencata.";
/** Condizioni di pagamento predefinite (edilizia italiana). */
export const DEFAULT_PAYMENT_TERMS = [
  "30% acconto alla firma del contratto",
  "30% a completamento prima fase lavori",
  "30% a completamento seconda fase lavori",
  "10% saldo a fine lavori",
];

export type EngineChannel = "web" | "whatsapp" | "assistant" | "widget";

/** Il preventivo com'è adesso, quando l'impresa chiede una correzione a parole (WhatsApp). */
type CurrentQuote = {
  titoloRiga1: string;
  titoloRiga2: string;
  cliente: { nome: string; indirizzo: string };
  descrizioneGenerale: string;
  capitoli: QuoteChapter[];
  /** Le stesse voci con la fonte di ogni prezzo, se il preventivo è nato dal motore. */
  original?: AiOriginalChapter[] | null;
  scontoPercentuale: number;
  ivaPercentuale: number;
  condizioniPagamento: string[];
  note: string;
};

export type EngineRequest = {
  userId: string;
  channel: EngineChannel;
  /** Le parole dell'impresa (o del visitatore del widget): da qui i prezzi dettati e i controlli. */
  rawInput: string;
  /** Il messaggio intero per il modello, se diverso da rawInput (dati del cliente, documenti allegati). */
  userMessage?: string;
  /** Il testo dei documenti allegati: un prezzo che sta lì è dell'impresa e non si tocca. */
  documentText?: string;
  imageDataUrls?: string[];
  misure?: Record<string, string | number>;
  client?: QuoteClientData | null;
  /** «Dove si fa il lavoro?» */
  jobCity?: string | null;
  jobProvince?: string | null;
  templateId?: string;
  targetTotalEur?: number | null;
  /** Rifare da capo un preventivo che esiste già: stesso giro, altro nome negli eventi. */
  regeneration?: boolean;
  /** Applica un'istruzione al preventivo che c'è, invece di generarne uno. */
  correction?: { instruction: string; current: CurrentQuote };
  log: Logger;
};

export type EngineUsage = { model: string; promptTokens: number; completionTokens: number; totalTokens: number; apiCost: number };

export type EngineQuote = {
  titoloRiga1: string;
  titoloRiga2: string;
  cliente: { nome: string; indirizzo: string };
  descrizioneGenerale: string;
  capitoli: QuoteChapter[];
  /** Le stesse voci con fonte, riferimento e «da controllare»: va in quote_ai_originals. */
  original: AiOriginalChapter[];
  /** Cosa c'era intorno: versione del motore, fonti usate, avvisi. I chiamanti aggiungono il loro. */
  context: AiOriginalContext;
  sconto: QuoteDiscount | null;
  condizioniPagamento: string[];
  subtotale: number;
  ivaPercentuale: number;
  ivaValore: number;
  totale: number;
  note: string;
  place: JobPlace;
  usage: EngineUsage;
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const round3 = (n: number) => Math.round(n * 1000) / 1000;
const sameText = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const samePrice = (a: number, b: number) => Math.abs(a - b) < 0.005;
const letter = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `${String.fromCharCode(65 + Math.floor(i / 26) - 1)}${String.fromCharCode(65 + (i % 26))}`);

/** I numeri con i decimali scritti in un documento («18,00», «1.250,50»): sono i suoi prezzi, non quantità intere qualsiasi. */
export function decimalAmounts(text: string): number[] {
  const out = new Set<number>();
  for (const m of text.matchAll(/\d{1,3}(?:\.\d{3})+,\d{1,2}|\d+[.,]\d{1,2}(?!\d)/g)) {
    const n = toNumber(m[0]);
    if (n > 0) out.add(round2(n));
  }
  return [...out];
}

type Priced = { voce: QuoteChapter["voci"][number]; meta: Pick<AiOriginalLine, "fonte" | "riferimento" | "prezzoIa" | "daControllare"> };

function describeSource(fonte: PriceSource, ref: PriceRef | null): string | undefined {
  if (ref) return ref.label;
  if (fonte === "dettato") return "Detto nella richiesta";
  if (fonte === "documento") return "Dal documento allegato";
  return undefined;
}

/** Puro: dai capitoli del modello al preventivo prezzato, con l'originale e gli avvisi. */
export function priceAndAssemble(p: { ai: AiQuote; refs: PriceRef[]; place: JobPlace; request: Pick<EngineRequest, "rawInput" | "documentText" | "misure" | "targetTotalEur" | "correction" | "channel" | "imageDataUrls">; ivaPercentuale: number; usage: EngineUsage }): EngineQuote {
  const { ai, refs, request } = p;
  // Nel widget scrive un possibile cliente, non l'impresa: i suoi prezzi e i suoi sconti non contano.
  const widget = request.channel === "widget";
  const dictated = widget ? [] : amountsInRequest(`${request.rawInput}\n${request.correction?.instruction ?? ""}`);
  const scontoPercentuale = widget ? 0 : ai.scontoPercentuale;
  const fromDocument = request.documentText ? decimalAmounts(request.documentText) : [];

  // In correzione le voci di prima tengono prezzo e fonte; un prezzo cambiato l'ha chiesto l'impresa.
  const previous = new Map<string, { price: number; meta: Priced["meta"] }>();
  request.correction?.current.capitoli.forEach((c, ci) => c.voci.forEach((v, vi) => {
    const o = request.correction!.current.original?.[ci]?.voci?.[vi];
    const known = o && samePrice(o.prezzoUnitario, v.prezzoUnitario);
    previous.set(`${sameText(v.descrizione)}|${normalizeUnit(v.um)}`, {
      price: v.prezzoUnitario,
      meta: known ? { fonte: o.fonte, riferimento: o.riferimento, prezzoIa: o.prezzoIa, daControllare: o.daControllare } : { fonte: "dettato", riferimento: "Corretto dall'impresa" },
    });
  }));

  const priced: { cap: AiQuote["capitoli"][number]; voci: Priced[] }[] = [];
  for (const cap of ai.capitoli) {
    const voci: Priced[] = [];
    for (const v of cap.voci) {
      const descrizione = cleanDescription(v.descrizione);
      if (!descrizione) continue;
      const um = displayUnit(v.um);
      const quantita = v.quantita > 0 ? round3(v.quantita) : 1;
      const aiPrice = v.prezzoUnitario > 0 ? round2(v.prezzoUnitario) : 0;
      let prezzoUnitario: number;
      let meta: Priced["meta"];
      const before = previous.get(`${sameText(descrizione)}|${normalizeUnit(um)}`);
      if (before) {
        prezzoUnitario = aiPrice > 0 ? aiPrice : before.price;
        meta = samePrice(prezzoUnitario, before.price) ? before.meta : { fonte: "dettato", riferimento: "Chiesto nella correzione" };
      } else if (aiPrice > 0 && !dictated.some((d) => samePrice(d, aiPrice)) && fromDocument.some((d) => samePrice(d, aiPrice))) {
        prezzoUnitario = aiPrice;
        meta = { fonte: "documento", riferimento: describeSource("documento", null) };
      } else {
        const r = resolveLinePrice({ description: descrizione, unit: um, aiPrice, cited: v.rif }, refs, dictated);
        prezzoUnitario = r.unitPrice;
        meta = { fonte: r.source, riferimento: describeSource(r.source, r.ref), ...(r.source !== "ia" && r.source !== "dettato" && aiPrice > 0 && !samePrice(aiPrice, r.unitPrice) ? { prezzoIa: aiPrice } : null), ...(r.check ? { daControllare: true } : null) };
      }
      voci.push({ voce: { descrizione, um, quantita, prezzoUnitario, totale: round2(quantita * prezzoUnitario) }, meta });
    }
    if (voci.length > 0) priced.push({ cap, voci });
  }

  let capitoli: QuoteChapter[] = retotal(priced.map(({ cap, voci }, i) => ({ lettera: letter(i), titolo: cap.titolo, osservazione: cap.osservazione || "Voce ordinaria", voci: voci.map((x) => x.voce), subtotale: 0 })));
  const avvisi: EngineWarning[] = [];

  // Totale chiesto dall'impresa: i prezzi si piegano tutti nella stessa proporzione.
  let scaled = false;
  if (request.targetTotalEur && request.targetTotalEur > 0) {
    const discount = scontoPercentuale > 0 ? 1 - scontoPercentuale / 100 : 1;
    const result = scaleToTarget(capitoli, request.targetTotalEur / (1 + p.ivaPercentuale / 100) / (discount || 1));
    capitoli = result.capitoli;
    scaled = result.scaled;
    if (!scaled) {
      const now = computeTotals(capitoli, scontoPercentuale, p.ivaPercentuale).totale;
      if (Math.abs(now - request.targetTotalEur) > request.targetTotalEur * 0.02) avvisi.push({ codice: "totale_chiesto", testo: `Il totale chiesto era ${Math.round(request.targetTotalEur).toLocaleString("it-IT")} €: con queste voci si arriva a ${Math.round(now).toLocaleString("it-IT")} €. Mancano voci o misure.` });
    }
  }

  const totals: Totals = computeTotals(capitoli, scontoPercentuale, p.ivaPercentuale);
  avvisi.push(...checkQuote({ capitoli, subtotale: totals.subtotale, requestText: `${request.rawInput}\n${request.correction?.instruction ?? ""}`, misure: request.misure }));

  const fonti: Partial<Record<PriceSource, number>> = {};
  const original: AiOriginalChapter[] = capitoli.map((c, ci) => ({
    ...c,
    voci: c.voci.map((v, vi) => {
      const meta = priced[ci]!.voci[vi]!.meta;
      if (meta.fonte) fonti[meta.fonte] = (fonti[meta.fonte] ?? 0) + 1;
      return { ...v, ...meta, ...(scaled ? { scalato: true } : null) };
    }),
  }));

  const count = (source: PriceRef["source"]) => refs.filter((r) => r.source === source).length;
  return {
    // Il titolo è «Preventivo» anche quando il modello non lo scrive o risponde col titolo di fabbrica di ieri.
    titoloRiga1: currentQuoteTitle(ai.titoloRiga1 ?? "") || QUOTE_DEFAULT_TITLE,
    titoloRiga2: stripLocationPlaceholder(ai.titoloRiga2 ?? ""),
    cliente: ai.cliente,
    descrizioneGenerale: ai.descrizioneGenerale,
    capitoli,
    original,
    context: {
      motore: ENGINE_VERSION,
      fonti,
      riferimenti: { listino: count("listino"), storico: count("storico"), prezzario: count("prezzario") },
      ...(avvisi.length > 0 ? { avvisi } : null),
      ...(request.targetTotalEur ? { targetTotal: true } : null),
      ...(request.imageDataUrls?.length ? { images: request.imageDataUrls.length } : null),
      ...(request.correction ? { regenerated: true } : null),
    },
    sconto: totals.sconto,
    condizioniPagamento: ai.condizioniPagamento ?? (widget ? [] : DEFAULT_PAYMENT_TERMS),
    subtotale: totals.subtotale,
    ivaPercentuale: p.ivaPercentuale,
    ivaValore: totals.ivaValore,
    totale: totals.totale,
    note: ai.note ?? DEFAULT_QUOTE_NOTE,
    place: p.place,
    usage: p.usage,
  };
}

// ── Computi dell'impresa (senza modello) ─────────────────────────────────────

type ComputoLine = { descrizione: string; um: string; quantita: number; prezzoUnitario: number; /** Il prezzo stava nel documento dell'impresa. */ fromDocument: boolean };
export type ComputoChapter = { lettera: string; titolo: string; osservazione: string; voci: ComputoLine[] };

/**
 * Puro. Un computo dell'impresa (incollato o caricato) non passa dal modello: le voci sono le sue.
 * Un prezzo scritto nel documento resta com'è. Dove il prezzo manca, prima si guardano listino,
 * storico e prezzario per nome; la stima fissa per parola chiave fa da ultimo gradino, segnata
 * «da controllare». Col totale chiesto dall'impresa i prezzi si piegano tutti in proporzione.
 */
export function assembleComputo(p: { chapters: ComputoChapter[]; refs: PriceRef[]; targetTotalEur?: number | null; ivaPercentuale: number; requestText: string; misure?: Record<string, string | number> }): { capitoli: QuoteChapter[]; original: AiOriginalChapter[]; context: AiOriginalContext; totals: Totals } {
  const fonti: Partial<Record<PriceSource, number>> = {};
  let original: AiOriginalChapter[] = retotal(p.chapters.filter((c) => c.voci.length > 0).map((c) => ({
    lettera: c.lettera, titolo: c.titolo, osservazione: c.osservazione, subtotale: 0,
    voci: c.voci.map((v): AiOriginalLine => {
      const base = { descrizione: v.descrizione, um: v.um, quantita: v.quantita > 0 ? v.quantita : 1, totale: 0 };
      if (v.fromDocument && v.prezzoUnitario > 0) {
        fonti.documento = (fonti.documento ?? 0) + 1;
        return { ...base, prezzoUnitario: v.prezzoUnitario, fonte: "documento" };
      }
      const r = resolveLinePrice({ description: v.descrizione, unit: v.um, aiPrice: v.prezzoUnitario, cited: null }, p.refs, []);
      const fonte: PriceSource = r.source === "ia" ? "stima" : r.source;
      fonti[fonte] = (fonti[fonte] ?? 0) + 1;
      return { ...base, prezzoUnitario: r.unitPrice, fonte, ...(r.ref ? { riferimento: r.ref.label } : null), ...(r.ref && !samePrice(r.unitPrice, v.prezzoUnitario) && v.prezzoUnitario > 0 ? { prezzoIa: v.prezzoUnitario } : null), ...(r.check ? { daControllare: true } : null) };
    }),
  })));

  if (p.targetTotalEur && p.targetTotalEur > 0) {
    const result = scaleToTarget(original, p.targetTotalEur / (1 + p.ivaPercentuale / 100), { anyFactor: true });
    if (result.scaled) original = result.capitoli.map((c) => ({ ...c, voci: c.voci.map((v) => ({ ...v, scalato: true })) }));
  }

  const capitoli = plainChapters(original);
  const totals = computeTotals(capitoli, 0, p.ivaPercentuale);
  const avvisi = checkQuote({ capitoli, subtotale: totals.subtotale, requestText: p.requestText, misure: p.misure });
  const count = (source: PriceRef["source"]) => p.refs.filter((r) => r.source === source).length;
  return {
    capitoli,
    original,
    context: { motore: ENGINE_VERSION, fonti, riferimenti: { listino: count("listino"), storico: count("storico"), prezzario: count("prezzario") }, ...(avvisi.length > 0 ? { avvisi } : null), ...(p.targetTotalEur ? { targetTotal: true } : null) },
    totals,
  };
}

/** Le voci come stanno sul preventivo, senza quello che serve solo all'originale. */
function plainChapters(original: AiOriginalChapter[]): QuoteChapter[] {
  return original.map((c) => ({ lettera: c.lettera, titolo: c.titolo, osservazione: c.osservazione, subtotale: c.subtotale, voci: c.voci.map(({ descrizione, um, quantita, prezzoUnitario, totale }) => ({ descrizione, um, quantita, prezzoUnitario, totale })) }));
}

/**
 * Dopo che le descrizioni sono state ritoccate (refusi, stile capitolato): le voci definitive, con
 * la fonte del prezzo che avevano nell'originale alla stessa posizione.
 */
export function withSources(capitoli: QuoteChapter[], original: AiOriginalChapter[]): AiOriginalChapter[] {
  return capitoli.map((c, ci) => ({
    ...c,
    voci: c.voci.map((v, vi) => {
      const o = original[ci]?.voci[vi];
      if (!o) return v;
      return { ...v, ...(o.fonte ? { fonte: o.fonte } : null), ...(o.riferimento ? { riferimento: o.riferimento } : null), ...(o.prezzoIa !== undefined ? { prezzoIa: o.prezzoIa } : null), ...(o.daControllare ? { daControllare: true } : null), ...(o.scalato ? { scalato: true } : null) };
    }),
  }));
}
