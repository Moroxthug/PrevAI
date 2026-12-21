// MOTORE-1 — pulizia e controlli su quello che esce dal motore: unità, descrizioni, quantità,
// totali ed euro al metro quadro. Tutto puro. Gli avvisi vanno all'impresa (nell'originale del
// preventivo, e nell'editor con MOTORE-2), mai sul PDF del cliente.
import type { EngineWarning, QuoteChapter } from "@workspace/db";
import { normalizeUnit } from "../priceCheck.js";

/** Le unità come le scrive l'app (listino e preventivo a mano). */
const DISPLAY_UNITS: Record<string, string> = {
  mq: "mq", ml: "ml", mc: "mc", cad: "cad", h: "ore", gg: "gg", kg: "kg", corpo: "a.c.", l: "lt", t: "t", q: "q", sacco: "sacco", conf: "conf", kw: "kw",
};

/** L'unità in una forma sola («m²», «MQ», «metri quadri» → «mq»); una che non si riconosce resta com'è, una vuota diventa «a.c.». */
export function displayUnit(um: string | null | undefined): string {
  const raw = (um ?? "").trim();
  if (!raw) return "a.c.";
  return DISPLAY_UNITS[normalizeUnit(raw)] ?? raw;
}

const unitKnown = (um: string) => normalizeUnit(um) in DISPLAY_UNITS;

/** Spazi, punteggiatura e maiuscola iniziale. Non tocca le parole. */
export function cleanDescription(s: string): string {
  const lines = s.replace(/\r/g, "").split("\n").map((l) => l.replace(/[ \t]+/g, " ").replace(/ +([,;:.])/g, "$1").replace(/([,;:])(?=[^\s\d])/g, "$1 ").trim()).filter(Boolean);
  const out = lines.join("\n").replace(/\.{2}(?!\.)/g, ".");
  return out ? out.charAt(0).toUpperCase() + out.slice(1) : out;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export type Totals = { subtotale: number; sconto: { percentuale: number; importoScontato: number } | null; imponibile: number; ivaValore: number; totale: number };

/** Ogni totale ricalcolato dalle voci: quantità × prezzo, capitoli, sconto, IVA. `importoScontato` è l'imponibile scontato (così lo leggono PDF e contratto). */
export function computeTotals(capitoli: QuoteChapter[], scontoPercentuale: number, ivaPercentuale: number): Totals {
  const subtotale = round2(capitoli.reduce((s, c) => s + c.subtotale, 0));
  const pct = scontoPercentuale > 0 && scontoPercentuale <= 100 ? scontoPercentuale : 0;
  const imponibile = pct > 0 ? round2(subtotale - round2((subtotale * pct) / 100)) : subtotale;
  const ivaValore = round2((imponibile * ivaPercentuale) / 100);
  return { subtotale, sconto: pct > 0 ? { percentuale: pct, importoScontato: imponibile } : null, imponibile, ivaValore, totale: round2(imponibile + ivaValore) };
}

/** Ricalcola totale di ogni voce e subtotale di ogni capitolo. */
export function retotal<T extends QuoteChapter>(capitoli: T[]): T[] {
  return capitoli.map((c) => {
    const voci = c.voci.map((v) => ({ ...v, totale: round2(v.quantita * v.prezzoUnitario) }));
    return { ...c, voci, subtotale: round2(voci.reduce((s, v) => s + v.totale, 0)) };
  });
}

/** La superficie che la richiesta dichiara: il numero più grande con «mq» accanto, fra 5 e 5.000. */
export function statedArea(text: string, misure?: Record<string, string | number>): number | null {
  const all = `${text}\n${misure ? Object.entries(misure).map(([k, v]) => `${k}: ${v}`).join("\n") : ""}`;
  let best = 0;
  for (const m of all.matchAll(/(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:mq|m2|m²|metri\s+quadr\w*)/gi)) {
    const n = Number(m[1]!.replace(",", "."));
    if (n >= 5 && n <= 5000 && n > best) best = n;
  }
  return best || null;
}

const FULL_RENOVATION = /ristrutturazion\w*\s+(complet\w*|total\w*|integral\w*)|chiavi\s+in\s+mano|ristruttur\w*\s+(tutt\w*|inter\w*)\s/i;
/** Sotto o sopra questi euro al metro quadro una ristrutturazione completa quasi certamente ha un errore. */
const EURO_MQ_MIN = 350;
const EURO_MQ_MAX = 2500;
/** Pareti e soffitti insieme stanno entro 4–5 volte il pavimento: oltre 6 è una quantità sbagliata. */
const MAX_AREA_FACTOR = 6;

const eur = (n: number) => new Intl.NumberFormat("it-IT", { maximumFractionDigits: 0 }).format(n);

/** Puro: cosa non torna nel preventivo. Una voce senza prezzo, un'unità sconosciuta, quantità più grandi della casa, euro al metro quadro fuori dal mondo. */
export function checkQuote(p: { capitoli: QuoteChapter[]; subtotale: number; requestText: string; misure?: Record<string, string | number> }): EngineWarning[] {
  const out: EngineWarning[] = [];
  const area = statedArea(p.requestText, p.misure);
  p.capitoli.forEach((c, capitolo) => {
    c.voci.forEach((v, voce) => {
      const nome = v.descrizione.split("\n")[0]!.slice(0, 60);
      if (!(v.prezzoUnitario > 0)) out.push({ codice: "prezzo_mancante", testo: `«${nome}» non ha un prezzo.`, capitolo, voce });
      if (!unitKnown(v.um)) out.push({ codice: "unita_sconosciuta", testo: `«${nome}»: l'unità «${v.um}» non è fra quelle dell'app.`, capitolo, voce });
      if (area && normalizeUnit(v.um) === "mq" && v.quantita > area * MAX_AREA_FACTOR) {
        out.push({ codice: "quantita_oltre_misura", testo: `«${nome}»: ${eur(v.quantita)} mq su un lavoro di ${eur(area)} mq.`, capitolo, voce });
      }
    });
  });
  if (area && FULL_RENOVATION.test(p.requestText) && p.subtotale > 0) {
    const perMq = p.subtotale / area;
    if (perMq < EURO_MQ_MIN || perMq > EURO_MQ_MAX) {
      out.push({ codice: "euro_mq", testo: `L'imponibile fa ${eur(perMq)} €/mq su ${eur(area)} mq: una ristrutturazione completa di solito sta fra 450 e 1.500 €/mq.` });
    }
  }
  const voci = p.capitoli.reduce((n, c) => n + c.voci.length, 0);
  if (voci > 0 && p.subtotale < 50) out.push({ codice: "totale_basso", testo: `Il preventivo ha ${voci} voci e un imponibile di ${eur(p.subtotale)} €.` });
  return out;
}

/**
 * Porta l'imponibile al totale chiesto dall'impresa piegando ogni prezzo nella stessa proporzione.
 * Fuori da metà–doppio non si piega niente: vuol dire che mancano voci o misure, non che i prezzi
 * vanno raddoppiati. Ritorna i capitoli e se li ha toccati.
 */
export function scaleToTarget<T extends QuoteChapter>(capitoli: T[], targetSubtotal: number, opts: { anyFactor?: boolean } = {}): { capitoli: T[]; scaled: boolean } {
  const current = capitoli.reduce((s, c) => s + c.subtotale, 0);
  if (!(current > 0) || !(targetSubtotal > 0)) return { capitoli, scaled: false };
  const factor = targetSubtotal / current;
  if (Math.abs(factor - 1) < 0.002) return { capitoli, scaled: false };
  // Un computo dell'impresa ha già tutte le voci: lì il totale chiesto vale qualunque sia la distanza.
  if (!opts.anyFactor && (factor < 0.5 || factor > 2)) return { capitoli, scaled: false };
  const scaled = capitoli.map((c) => ({ ...c, voci: c.voci.map((v) => ({ ...v, prezzoUnitario: round2(v.prezzoUnitario * factor) })) }));
  return { capitoli: retotal(scaled), scaled: true };
}

// ── Refusi ───────────────────────────────────────────────────────────────────

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length]!;
}

const digits = (s: string) => (s.match(/\d+/g) ?? []).join(" ");

/**
 * Puro: la correzione si accetta solo se è un ritocco. Stessi numeri, stesso numero di parole
 * (±1) e pochi caratteri cambiati: al più 3, o il 12 % del testo se è lungo.
 */
export function acceptCorrection(original: string, corrected: string): boolean {
  const a = original.trim(), b = corrected.trim();
  if (!b || a === b) return false;
  if (digits(a) !== digits(b)) return false;
  if (Math.abs(a.split(/\s+/).length - b.split(/\s+/).length) > 1) return false;
  if (a.length > 1200) return false;
  return levenshtein(a.toLowerCase(), b.toLowerCase()) <= Math.max(3, Math.floor(a.length * 0.12));
}
