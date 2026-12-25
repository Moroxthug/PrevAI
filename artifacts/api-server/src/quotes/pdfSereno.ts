// DOC-1 — il PDF del preventivo nel look «Sereno» (bianco, un solo carattere,
// viola solo come tinta). Sostituisce il disegno di quotes/pdf.ts quando
// `quotePdfLook()` dice "sereno"; finché il titolare non dà il via resta spento
// e in produzione esce il PDF di sempre.
//
// Cosa cambia per chi lo riceve: il totale e la validità sono in prima pagina;
// gli importi hanno un formato solo («2.000,00 €», sempre col punto delle
// migliaia); le date sono quelle del preventivo, non del giorno in cui si
// scarica; una voce non si spezza fra due pagine e l'intestazione di un
// capitolo non resta sola in fondo; le firme stanno dentro i margini; niente
// frasi tutte in maiuscolo. Il modello scelto nell'editor (Standard,
// Professionale, Elegante) qui si vede: prima il PDF era uguale per tutti.
//
// Due passi, tutti e due senza database: `serenoModel` legge il preventivo e
// decide che cosa si scrive, `serenoDoc` lo impagina per pdfmake.
import type { Content, TDocumentDefinitions, TableCell, Style } from "pdfmake/interfaces";
import type { QuoteChapter, QuoteDiscount, QuoteCompanySnapshot, QuoteClientData, quotesTable, businessProfilesTable } from "@workspace/db";
import { normalizeProvince, readQuoteClientData } from "@workspace/db";
import { fmtDateLong, QUOTE_DEFAULT_TITLE, QUOTE_ACCEPTANCE_TEXT, QUOTE_NB, MARKET } from "@workspace/config";
import { getPdfmake, pdfInfo, type PdfProvenance } from "../lib/pdfmake.js";
import { quoteTaxLinesFor, fmtRate, qt } from "./i18n.js";
import { senzaBandoNonVerificato } from "../incentives/calc.js";
import { stripLocationPlaceholder } from "./titles.js";

type QuoteRow = typeof quotesTable.$inferSelect;
type ProfileRow = typeof businessProfilesTable.$inferSelect | null;

// ── Il look ───────────────────────────────────────────────────────────────────
// I colori sono quelli di «Sereno» (docs/DESIGN-SYSTEM.md): inchiostro, testo,
// secondario, righe, e il viola del marchio solo come tinta dei due riquadri del totale.
const INK = "#16132d";
const TEXT = "#43415a";
const MUTED = "#656379";
const FAINT = "#8b899c";
const LINE = "#e9e8f1";
const TINT = "#f1edfe";
const GREEN = "#067d68";
const AMBER = "#8a5a00";

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MX = 46;
const MT = 50;
const MB = 62;
const W = PAGE_W - MX * 2;
/** Dove finisce il corpo della pagina, dall'alto. */
const BODY_BOTTOM = PAGE_H - MB;
/** L'altezza di una riga di Plus Jakarta Sans, in em. */
const LINE_H = 1.26;
// pdfmake passa `fontFeatures` così com'è a fontkit, che oltre all'elenco delle sigle accetta
// { sigla: accesa o spenta }: è l'unico modo di spegnere le legature. Con «fi» fuso in un glifo solo
// chi cerca o copia «firma» in Firefox trova «frma»; qui ogni lettera resta una lettera.
type Features = NonNullable<Style["fontFeatures"]>;
const PLAIN = { liga: false } as unknown as Features;
/** Cifre tabellari, come negli importi dell'app: nelle colonne i numeri si incolonnano. */
const TNUM = { liga: false, tnum: true } as unknown as Features;

/** Larghezza stimata, in punti, di un numero scritto a cifre tabellari (le misure sono quelle di Plus Jakarta Sans). */
function numWidth(text: string, size: number): number {
  let em = 0;
  for (const ch of text) em += /\d/.test(ch) ? 0.6 : ch === "€" ? 0.78 : ch === "−" ? 0.66 : ch === "\u00a0" || ch === " " ? 0.18 : ch === "." || ch === "," ? 0.38 : 0.62;
  return em * size;
}

/**
 * Larghezza stimata, in punti, di un testo in Plus Jakarta Sans (un po' abbondante: serve a contare
 * le righe che occuperà, non a impaginare). Le misure per carattere vengono dal carattere vero.
 */
export function textWidth(text: string, size: number): number {
  let em = 0;
  for (const ch of text) {
    em += ch === " " || ch === "\u00a0" ? 0.26 : /[iìíjlI.,;:'’!|]/.test(ch) ? 0.29 : /[frt()\-–/]/.test(ch) ? 0.4 : /[mwMW%@]/.test(ch) ? 0.92 : /[A-ZÀ-Ý]/.test(ch) ? 0.71 : /\d/.test(ch) ? 0.61 : 0.6;
  }
  return em * size;
}

// ── Numeri, date, testi ───────────────────────────────────────────────────────

const NF_MONEY = new Intl.NumberFormat(MARKET.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" } as unknown as Intl.NumberFormatOptions);
const NF_QTY = new Intl.NumberFormat(MARKET.locale, { maximumFractionDigits: 2, useGrouping: "always" } as unknown as Intl.NumberFormatOptions);

/** «2.000,00 €»: sempre il punto delle migliaia (l'italiano di Intl lo toglie sotto 10.000) e il simbolo dopo, con uno spazio che non va a capo. */
export function eur(n: number): string {
  return `${NF_MONEY.format(Number.isFinite(n) ? n : 0)}\u00a0€`;
}

/** «20», «12,5», «1.250»: la quantità senza zeri in coda. */
export function qty(n: number): string {
  return NF_QTY.format(Number.isFinite(n) ? n : 0);
}

const UNITS = new Set(["mq", "ml", "mc", "m", "m²", "m³", "m2", "m3", "cad", "cad.", "pz", "pz.", "nr", "nr.", "n.", "h", "ore", "ora", "kg", "q", "q.li", "t", "lt", "l", "gg", "giorni", "giorno", "a corpo", "a.c.", "corpo", "forfait", "kit", "set", "punto", "punti", "mese", "mesi", "coppia", "viaggio", "viaggi"]);

/** L'unità come si scrive: «Mq» e «MQ» diventano «mq». Un'unità che non conosciamo resta com'è stata scritta. */
export function unitLabel(um: string): string {
  const u = pdfText(um).trim();
  const low = u.toLowerCase();
  if (low === "m2") return "m²";
  if (low === "m3") return "m³";
  if (low === "a.c") return "a.c.";
  return UNITS.has(low) ? low : u;
}

// I caratteri che il sottoinsieme latino di Plus Jakarta Sans disegna davvero (letti dal file con fontkit).
const DRAWN = /[\u0020-\u007e\u00a0-\u00ac\u00ae-\u00ff\u0102\u0131\u0152\u0153\u02c6\u02da\u02dc\u2002\u2009\u2013\u2014\u2018-\u201a\u201c-\u201e\u2022\u2026\u2032\u2033\u2039\u203a\u2044\u20ac\u2122\u2191\u2193\u2212\u2215\n]/;
const SWAP: Record<string, string> = {
  "≥": ">=", "≤": "<=", "→": "->", "←": "<-", "⇒": "=>", "≈": "~", "≠": "!=", "‐": "-", "‑": "-", "‒": "-", "―": "—",
  "㎡": "m²", "㎥": "m³", "℃": "°C", "№": "N°", "◦": "-", "▪": "-", "■": "-", "●": "•", "‣": "•", "\t": " ", "ʼ": "’", "‛": "‘", "‟": "“",
  "ł": "l", "Ł": "L", "đ": "d", "Đ": "D", "ħ": "h", "ŧ": "t",
  "φ": "Ø", "Φ": "Ø", "⌀": "Ø", "μ": "µ", "Ω": "ohm", "λ": "lambda", "Δ": "delta", "π": "pi",
};

/** Un testo che deve stare su una riga sola: oltre `max` caratteri si tronca coi puntini. */
function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/**
 * Un testo scritto dall'impresa, pronto per il carattere del PDF: quello che il
 * carattere non disegna (uscirebbe un quadratino) diventa il suo equivalente
 * («≥» → «>=», «ș» → «s») oppure si toglie (le emoji).
 */
export function pdfText(s: string | null | undefined): string {
  if (!s) return "";
  let out = "";
  for (const ch of s.replace(/\r\n?/g, "\n")) {
    if (DRAWN.test(ch)) { out += ch; continue; }
    const swap = SWAP[ch];
    if (swap !== undefined) { out += swap; continue; }
    const base = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (base && base !== ch && [...base].every((c) => DRAWN.test(c))) out += base;
  }
  return out;
}

/**
 * Il logo, se è un'immagine che il PDF sa disegnare (PNG o JPEG). Si guarda ai primi byte e non al tipo
 * dichiarato: un logo caricato come WebP o SVG farebbe fallire tutto il documento, e allora si lascia fuori.
 */
export function pdfLogo(dataUri: string | null | undefined): string | null {
  const base64 = dataUri?.match(/^data:[^;,]*;base64,(.+)$/s)?.[1];
  if (!base64) return null;
  const head = Buffer.from(base64.slice(0, 16), "base64");
  if (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) return `data:image/png;base64,${base64}`;
  if (head[0] === 0xff && head[1] === 0xd8) return `data:image/jpeg;base64,${base64}`;
  return null;
}

/** Il numero e la data di un preventivo dal testo «N° 48.2026 del 21/09/2026» (o «No. 12.2026 - 21/09/2026»). */
export function quoteNumberAndDate(numeroData: string | null | undefined, fallback: { id: string; createdAt: Date }): { number: string; date: Date } {
  const raw = (numeroData ?? "").trim();
  if (!raw) return { number: fallback.id.slice(0, 4).toUpperCase(), date: fallback.createdAt };
  const m = raw.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  let date = fallback.createdAt;
  let rest = raw;
  if (m) {
    const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) {
      date = new Date(Date.UTC(y, mo - 1, d, 12));
      rest = (raw.slice(0, m.index) + raw.slice((m.index ?? 0) + m[0].length)).replace(/\s*(?:\bdel\b|[-–—,])\s*$/i, "").replace(/^\s*(?:\bdel\b|[-–—,])\s*/i, "");
    }
  }
  const number = rest.replace(/^\s*(?:preventivo|offerta)?\s*(?:numero|num\.?|n[°ºo]?\.?)?\s*(?=\d)/i, "").trim();
  return { number: number || fallback.id.slice(0, 4).toUpperCase(), date };
}

/** I giorni di validità scritti nella nota («Preventivo valido 30 giorni», «Validità dell'offerta: 60 gg»), se ci sono. */
export function validityDays(note: string | null | undefined): number | null {
  const m = (note ?? "").match(/valid(?:ità|[oaie])[^.\d\n]{0,40}?(\d{1,3})\s*(?:giorni|gg)\b/i);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 365 ? n : null;
}

/** Vero se la nota dice solo la validità: è già in prima pagina, non serve ripeterla in fondo. */
function noteIsOnlyValidity(note: string): boolean {
  return /^\s*(?:il\s+)?(?:presente\s+)?preventivo\s+(?:è\s+)?valido\s+(?:per\s+)?\d{1,3}\s*(?:giorni|gg)(?:\s+dalla\s+data(?:\s+di\s+emissione)?)?\.?\s*$/i.test(note);
}

// ── Il modello: che cosa si scrive ────────────────────────────────────────────

type SerenoTemplate = "standard" | "arosio" | "mariagrazia";

type SerenoLine = { n: string; title: string; detail: string; qty: string; unit: string; price: string; amount: string };
type SerenoChapter = { code: string; title: string; note: string; subtotal: string; lines: SerenoLine[]; long: boolean };

export type SerenoModel = {
  /** «Preventivo», «Offerta» (modello Elegante) o «Capitolato tecnico». */
  label: string;
  template: SerenoTemplate;
  number: string;
  date: string;
  validUntil: string | null;
  /** Il titolo del documento: «Analisi Economica e Computo Metrico Prezzato», «Offerta Commerciale» o quello scritto dall'impresa. C'è sempre. */
  documentTitle: string;
  /** Il titolo del lavoro («Rifacimento bagno – Milano (MI)»), piccolo sotto quello del documento; vuoto se il preventivo non ne ha uno. */
  jobTitle: string;
  company: { name: string; lines: string[]; logo: string | null };
  client: { name: string; lines: string[] };
  chapters: SerenoChapter[];
  subtotal: string;
  totalRows: { label: string; value: string }[];
  totalLabel: string;
  total: string;
  /** Sotto il totale in prima pagina: «IVA 22 % inclusa». */
  taxNote: string;
  incentives: { rows: { label: string; value: string; saving: boolean }[]; outlay: string } | null;
  payment: string[];
  exclusions: string[];
  note: string;
  accepted: string | null;
  draft: boolean;
  /** La riga in fondo a ogni pagina: bozza, marchio PrevAI sul piano gratuito, marcatura IA (AI Act art. 50). */
  legal: string;
  docTitle: string;
  provenance: PdfProvenance;
};

export type SerenoOptions = {
  kind: "preventivo" | "capitolato";
  /** Bozza non sbloccata o piano gratuito: filigrana e riga «documento provvisorio». */
  draft: boolean;
  /** Piano gratuito: la riga in fondo porta il nome PrevAI. */
  branded: boolean;
  provenance: PdfProvenance;
  /** Il logo dell'impresa già letto dallo storage, come data URI. */
  logo: string | null;
};

const FILLER_NOTES = new Set(["voce ordinaria", "voce standard", "standard item", ""]);
const QUOTEAI_DEFAULT_TITLE = "Project Quote & Itemized Estimate";
/** Una frase scritta tutta in maiuscolo, riscritta normale: le stesse parole, senza gridare. */
const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
// Le parole sono quelle legali di sempre (lib/config e quotes/i18n): qui cambiano solo le maiuscole.
const NB = sentence(QUOTE_NB.replace(/^N\.B\.\s*/i, ""));
const LEGAL_DRAFT = sentence(qt("provisional"));
// Anche i nomi delle due sezioni sono quelli del PDF di sempre («1. RIEPILOGO», «2. COMPUTO METRICO ESTIMATIVO»), senza il numero.
const SECTION_SUMMARY = sentence(qt("summary").replace(/^\d+\.\s*/, ""));
const SECTION_DETAIL = sentence(qt("detailedBoq").replace(/^\d+\.\s*/, ""));

function chapterCode(template: SerenoTemplate, cap: QuoteChapter, ci: number): string {
  if (template === "arosio") return String(ci + 1).padStart(2, "0");
  return pdfText(cap.lettera) || String.fromCharCode(65 + (ci % 26));
}

function lineNumber(template: SerenoTemplate, ci: number, vi: number, flat: number): string {
  if (template === "arosio") return `${ci + 1}.${vi + 1}`;
  if (template === "mariagrazia") return String(flat);
  return String(vi + 1);
}

export function serenoModel(quote: QuoteRow, profile: ProfileRow, opts: SerenoOptions): SerenoModel {
  const template: SerenoTemplate = quote.templateId === "arosio" || quote.templateId === "mariagrazia" ? quote.templateId : "standard";
  const capitoli: QuoteChapter[] = Array.isArray(quote.capitoli) ? (quote.capitoli as QuoteChapter[]).filter((c) => c && Array.isArray(c.voci)) : [];
  const clientData = readQuoteClientData(quote.clientData as QuoteClientData | null);
  const sconto = quote.sconto as QuoteDiscount | null;
  const snap = (quote.companySnapshot as QuoteCompanySnapshot | null) ?? null;
  const province = normalizeProvince(quote.province) ?? normalizeProvince(clientData.province) ?? normalizeProvince(profile?.province) ?? null;
  const taxLines = quoteTaxLinesFor(quote, province);
  const subtotale = Number(quote.subtotale);
  const totale = Number(quote.totale);

  // Impresa
  const companyName = pdfText(snap?.companyName || profile?.companyName || "");
  const vat = pdfText(snap?.vatNumber || profile?.vatNumber || "");
  const address = pdfText(snap?.address || profile?.address || "");
  const phone = pdfText(snap?.phone || profile?.phone || "");
  const email = pdfText(snap?.email || profile?.email || "");
  const companyLines = [vat ? `P. IVA ${vat}` : "", address, [phone ? `Tel. ${phone}` : "", email].filter(Boolean).join("  ·  ")].filter(Boolean);

  // Cliente
  const place = [pdfText(clientData.postalCode), pdfText(clientData.city), clientData.province ? `(${pdfText(clientData.province).toUpperCase()})` : ""].filter(Boolean).join(" ");
  const fiscal = [clientData.businessNumber ? `C.F. ${pdfText(clientData.businessNumber)}` : "", clientData.partitaIva ? `P. IVA ${pdfText(clientData.partitaIva)}` : ""].filter(Boolean).join("  ·  ");
  const clientLines = [pdfText(clientData.indirizzo), clientData.city ? place : "", fiscal].filter(Boolean);

  // Numero, data, validità: quelle del preventivo, non del giorno in cui si scarica.
  const { number, date } = quoteNumberAndDate(quote.numeroPreventivoData, { id: quote.id, createdAt: quote.createdAt });
  const days = validityDays(quote.note);
  const validUntil = days ? fmtDateLong(new Date(date.getTime() + days * 86_400_000)) : null;

  // Titoli, come nel PDF di sempre e nel foglio dell'editor («il PDF finale rispecchia questo stile»): la prima
  // riga è il titolo del documento («Analisi Economica e Computo Metrico Prezzato», «Offerta Commerciale», o
  // quello scritto dall'impresa), la seconda, piccola, il titolo del lavoro. La descrizione generale non si
  // stampa: il PDF di sempre non l'ha mai stampata, e ripete il titolo.
  // Il titolo predefinito di QuoteAI rimasto su qualche riga importata diventa quello italiano.
  const riga1Raw = pdfText(quote.titoloPreventivoRiga1).trim();
  const riga1 = riga1Raw && riga1Raw !== QUOTEAI_DEFAULT_TITLE ? riga1Raw : QUOTE_DEFAULT_TITLE;
  // I preventivi vecchi possono avere nel titolo il segnaposto «– [Comune] ([Prov])»: qui non si stampa.
  const riga2 = stripLocationPlaceholder(pdfText(quote.titoloPreventivoRiga2));
  const label = opts.kind === "capitolato" ? "Capitolato tecnico" : template === "mariagrazia" ? "Offerta" : "Preventivo";
  const documentTitle = riga1;
  const jobTitle = riga2 && riga2.toLowerCase() !== riga1.toLowerCase() ? riga2 : "";

  // Voci
  let flat = 0;
  const chapters: SerenoChapter[] = capitoli.map((cap, ci) => {
    const lines = cap.voci.map((v, vi) => {
      flat += 1;
      const [first, ...rest] = pdfText(v.descrizione).split("\n");
      return {
        n: lineNumber(template, ci, vi, flat),
        title: (first ?? "").trim(),
        detail: rest.join("\n").trim(),
        qty: qty(Number(v.quantita)),
        unit: unitLabel(v.um ?? ""),
        price: eur(Number(v.prezzoUnitario)),
        amount: eur(Number(v.totale)),
      };
    });
    const note = pdfText(cap.osservazione).trim();
    return {
      code: chapterCode(template, cap, ci),
      title: pdfText(cap.titolo).trim(),
      note: FILLER_NOTES.has(note.toLowerCase()) ? "" : note,
      subtotal: eur(Number(cap.subtotale)),
      lines,
      // Una descrizione lunghissima non sta in una pagina: quella tabella può spezzare le righe.
      long: cap.voci.some((v) => (v.descrizione ?? "").length > 1800),
    };
  });

  // Totali
  const totalRows: { label: string; value: string }[] = [{ label: "Imponibile", value: eur(subtotale) }];
  if (sconto && sconto.percentuale > 0) {
    totalRows.push({ label: `Sconto ${fmtRate(sconto.percentuale)}`, value: `−\u00a0${eur(subtotale - sconto.importoScontato)}` });
    totalRows.push({ label: "Imponibile scontato", value: eur(sconto.importoScontato) });
  }
  if (taxLines.length === 0) totalRows.push({ label: "Operazione senza IVA", value: "" });
  for (const line of taxLines) totalRows.push({ label: line.display, value: eur(line.amount) });
  const taxNote = taxLines.length === 1 ? `${taxLines[0]!.display} inclusa` : taxLines.length > 1 ? "IVA inclusa" : "Operazione senza IVA";

  const legal = opts.draft
    ? LEGAL_DRAFT
    : opts.branded
      ? qt(opts.provenance === "ai" ? "generatedWithAi" : "generatedWith")
      : opts.provenance === "ai" ? qt("aiDisclosure") : "";

  const note = pdfText(quote.note).trim();
  const logo = pdfLogo(opts.logo);

  return {
    label,
    template,
    number,
    date: fmtDateLong(date),
    validUntil,
    documentTitle,
    jobTitle,
    company: { name: companyName, lines: companyLines, logo },
    client: { name: pdfText(clientData.nome).trim(), lines: clientLines },
    chapters,
    subtotal: eur(subtotale),
    totalRows,
    totalLabel: taxLines.length > 0 ? "Totale IVA inclusa" : "Totale",
    total: eur(totale),
    taxNote,
    incentives: incentivesOf(clientData, totale),
    payment: (Array.isArray(quote.condizioniPagamento) ? quote.condizioniPagamento : []).map((c) => pdfText(c).trim()).filter(Boolean),
    exclusions: (Array.isArray(quote.exclusions) ? quote.exclusions : []).map((x) => pdfText(x).trim()).filter(Boolean),
    note: note && !noteIsOnlyValidity(note) ? note : "",
    accepted: quote.acceptedAt && quote.acceptedByName ? qt("acceptedOnline", undefined, { name: pdfText(quote.acceptedByName), date: fmtDateLong(quote.acceptedAt) }) : null,
    draft: opts.draft,
    legal,
    docTitle: `${label} ${number}${companyName ? ` — ${companyName}` : ""}`,
    provenance: opts.provenance,
  };
}

// Il riquadro incentivi del widget (bonus statale, bando locale, IVA agevolata): gli stessi numeri di quotes/pdf.ts.
function incentivesOf(clientData: QuoteClientData, totale: number): SerenoModel["incentives"] {
  const d = clientData.incentivesData && senzaBandoNonVerificato(clientData.incentivesData);
  if (!d || (!d.bonusStataleApplicato && !d.bandoRegionaleApplicato)) return null;
  const detrazione = Number(d.detrazioneFiscaleDecennale ?? (d.detrazioneAnnuaStimata ?? 0) * 10) || 0;
  const bandoLocale = Number(d.contributoRegionaleStimato ?? 0) || 0;
  const scontoIva = Number(d.scontoIvaStimato ?? 0) || 0;
  const esborso = Number(d.esborsoImmediatoStimato ?? d.costoNettoStimato ?? Math.max(0, totale - scontoIva)) || totale;
  const hasBando = !!d.bandoRegionaleApplicato && !/^Nessun/.test(d.bandoRegionaleApplicato);
  const rows: { label: string; value: string; saving: boolean }[] = [];
  if (d.bonusStataleApplicato) rows.push({ label: `Detrazione statale: ${pdfText(d.bonusStataleApplicato)}`, value: detrazione ? `−\u00a0${eur(detrazione)} in 10 anni` : "", saving: false });
  if (hasBando) rows.push({ label: `Contributo locale: ${pdfText(d.bandoRegionaleApplicato)}`, value: bandoLocale ? `−\u00a0${eur(bandoLocale)}` : "", saving: true });
  if (scontoIva) rows.push({ label: "Risparmio IVA agevolata 10 %", value: `−\u00a0${eur(scontoIva)}`, saving: true });
  return { rows, outlay: eur(esborso) };
}

// ── L'impaginazione ───────────────────────────────────────────────────────────

const M = (l: number, t: number, r: number, b: number): [number, number, number, number] => [l, t, r, b];
const rule = (width = W, color = LINE, lineWidth = 0.75): Content => ({ canvas: [{ type: "line", x1: 0, y1: 0, x2: width, y2: 0, lineWidth, lineColor: color }] });
const eyebrow = (text: string, extra: Record<string, unknown> = {}): Content => ({ text: text.toUpperCase(), font: "SerenoMedio", bold: true, fontSize: 7.5, characterSpacing: 0.45, color: MUTED, ...extra } as Content);
type Keep = Map<string, number>;
/** Il titolo di una sezione. Con un `id` entra nella regola di `pageBreakBefore` (vedi serenoDoc). */
const heading = (text: string, top = 20, id?: string): Content => ({ text, fontSize: 12, bold: true, color: INK, margin: M(0, top, 0, 8), ...(id ? { id } : {}) } as Content);
/** Quanto occupa un titolo di sezione sotto la sua prima riga: il testo e il margine. */
const HEADING_H = 12 * LINE_H + 8;

/** Quante righe occupa un testo in una colonna larga `width` (stima). */
function linesOf(text: string, size: number, width: number): number {
  return text.split("\n").reduce((n, part) => n + Math.max(1, Math.ceil(textWidth(part, size) / width)), 0);
}

/** Il titolo del lavoro: grande se è corto, più piccolo se è una frase intera (quelli scritti dall'IA spesso lo sono). */
/** La cifra grande del totale si restringe quando è lunga, così non esce dal riquadro. */
function totalSize(total: string): number {
  return total.length <= 11 ? 23 : total.length <= 13 ? 20 : 17;
}

/**
 * Un titolo al centro che va su due righe le prende lunghe uguali: senza, l'ultima parola («Milano (MI)»)
 * resta sola sulla seconda. Se sta in una riga, o ne servono più di due, resta com'è.
 */
export function balanced(text: string, size: number, width: number): string {
  const full = textWidth(text, size);
  if (full <= width * 0.97 || full > width * 1.9) return text;
  let best = -1;
  let bestGap = Infinity;
  for (let i = text.indexOf(" "); i > 0; i = text.indexOf(" ", i + 1)) {
    // Il trattino che introduce il luogo resta con quello che lo segue: «… muro / – Milano (MI)» no.
    if (/^[–-]$/.test(text.slice(i + 1, i + 2)) && text[i + 2] === " ") continue;
    const gap = Math.abs(textWidth(text.slice(0, i), size) - textWidth(text.slice(i + 1), size));
    if (gap < bestGap) { bestGap = gap; best = i; }
  }
  return best < 0 ? text : `${text.slice(0, best)}\n${text.slice(best + 1)}`;
}

function firstPageHead(m: SerenoModel): Content[] {
  const company: Content = {
    stack: [
      { text: m.company.name || " ", fontSize: 14, bold: true, color: INK },
      ...m.company.lines.map((l) => ({ text: l, fontSize: 8.5, color: MUTED, margin: M(0, 2.5, 0, 0) })),
    ],
  };
  const left: Content = m.company.logo
    ? ({ columns: [{ image: m.company.logo, fit: [52, 52], width: "auto" }, { ...(company as object), width: "*" }], columnGap: 12 } as Content)
    : company;
  return [
    {
      columns: [
        { ...(left as object), width: "*" },
        {
          width: "auto",
          stack: [
            eyebrow(m.label, { alignment: "right" }),
            { text: `N. ${clip(m.number, 22)}`, fontSize: 13, bold: true, color: INK, alignment: "right", noWrap: true, margin: M(0, 4, 0, 0) },
            { text: m.date, fontSize: 9, color: TEXT, alignment: "right", noWrap: true, margin: M(0, 2, 0, 0) },
          ],
        },
      ],
      columnGap: 20,
    } as Content,
    { ...(rule() as object), margin: M(0, 16, 0, 20) } as Content,
    // Come «.paper-title» nel foglio dell'editor: il titolo del documento al centro, in maiuscolo e spaziato;
    // sotto, piccolo, il titolo del lavoro. Niente titolone e niente paragrafo: è un preventivo, non una relazione.
    { text: m.documentTitle.toLocaleUpperCase("it-IT"), font: "SerenoMedio", bold: true, fontSize: 11.5, color: INK, alignment: "center", characterSpacing: 0.6, lineHeight: 1.15 } as Content,
    ...(m.jobTitle ? [{ text: balanced(m.jobTitle, 10, W), font: "SerenoMedio", fontSize: 10, color: MUTED, alignment: "center", lineHeight: 1.25, margin: M(0, 3, 0, 0) } as Content] : []),
  ];
}

/** Cliente a sinistra, e a destra il riquadro col totale e la validità: la prima cosa che chi riceve il preventivo cerca. */
function clientAndTotal(m: SerenoModel): Content {
  const cardW = 218;
  const cardH = m.validUntil ? 96 : 84;
  const size = totalSize(m.total);
  return {
    columns: [
      {
        width: "*",
        stack: [
          eyebrow("Cliente"),
          { text: m.client.name || "—", fontSize: 12, bold: true, color: INK, margin: M(0, 5, 0, 1) },
          ...m.client.lines.map((l) => ({ text: l, fontSize: 9, color: TEXT, margin: M(0, 2.5, 0, 0) })),
        ],
      },
      {
        width: cardW,
        stack: [
          { canvas: [{ type: "rect", x: 0, y: 0, w: cardW, h: cardH, r: 14, color: TINT }] },
          {
            relativePosition: { x: 18, y: -cardH + 14 },
            stack: [
              eyebrow(m.totalLabel),
              { text: m.total, fontSize: size, bold: true, color: INK, fontFeatures: TNUM, margin: M(0, 23 - size + 3, 0, 0) },
              { text: m.taxNote, fontSize: 8.5, color: TEXT, margin: M(0, 3, 0, 0) },
              ...(m.validUntil ? [{ text: [{ text: "Valido fino al " }, { text: m.validUntil, font: "SerenoMedio", bold: true, color: INK }], fontSize: 8.5, color: TEXT, margin: M(0, 2.5, 0, 0) }] : []),
            ],
          },
        ],
      },
    ],
    columnGap: 24,
    margin: M(0, 20, 0, 4),
  } as Content;
}

const thinRows = (rows: number, opts: { top?: boolean; bottom?: boolean; pad?: number } = {}) => ({
  hLineWidth: (i: number) => (i === 0 ? (opts.top ? 0.75 : 0) : i === rows ? (opts.bottom === false ? 0 : 0.75) : 0.5),
  vLineWidth: () => 0,
  hLineColor: () => LINE,
  paddingLeft: (i: number) => (i === 0 ? 0 : 8),
  paddingRight: () => 0,
  paddingTop: () => opts.pad ?? 5.5,
  paddingBottom: () => opts.pad ?? 5.5,
});

function summary(m: SerenoModel, keep: Keep): Content[] {
  if (m.template === "mariagrazia" || m.chapters.length < 2) return [];
  const body: TableCell[][] = m.chapters.map((c) => [
    { text: c.code, font: "SerenoMedio", bold: true, fontSize: 9.5, color: MUTED },
    { stack: [{ text: c.title, fontSize: 10, color: INK }, ...(c.note ? [{ text: c.note, fontSize: 8, color: MUTED, margin: M(0, 2, 0, 0) }] : [])] },
    { text: c.subtotal, fontSize: 10, color: INK, alignment: "right", fontFeatures: TNUM, noWrap: true },
  ]);
  body.push([
    { text: "" },
    { text: "Imponibile", font: "SerenoMedio", bold: true, fontSize: 10, color: INK },
    { text: m.subtotal, bold: true, fontSize: 10, color: INK, alignment: "right", fontFeatures: TNUM, noWrap: true },
  ]);
  // Sotto il titolo deve starci almeno la prima riga (col suo eventuale commento).
  keep.set("riepilogo", 10 * LINE_H + 8 * LINE_H + 2 + 12);
  return [
    heading(SECTION_SUMMARY, 20, "riepilogo"),
    { table: { widths: [22, "*", "auto"], dontBreakRows: true, body }, layout: thinRows(body.length, { top: true, bottom: false }) } as Content,
  ];
}

/** Lo spazio sopra e sotto una voce, quello fra due colonne, e l'interlinea della descrizione. */
const ROW_PAD = 5.5;
const COL_GAP = 7;
const DESC_LH = 1.12;
const th = (text: string, extra: Record<string, unknown> = {}): TableCell => ({ text, font: "SerenoMedio", bold: true, fontSize: 7.5, color: FAINT, characterSpacing: 0.3, ...extra } as TableCell);

function lineRow(l: SerenoLine): TableCell[] {
  const description: TableCell = l.detail
    ? { stack: [{ text: l.title, font: "SerenoMedio", bold: true, fontSize: 9.5, color: INK, lineHeight: DESC_LH }, { text: l.detail, fontSize: 8.5, color: TEXT, lineHeight: 1.25, margin: M(0, 2, 0, 0) }] }
    : { text: l.title, fontSize: 9.5, color: INK, lineHeight: DESC_LH };
  return [
    { text: l.n, fontSize: 8.5, color: FAINT, fontFeatures: TNUM, margin: M(0, 0.6, 0, 0) },
    description,
    { text: l.qty, fontSize: 9.5, color: TEXT, alignment: "right", fontFeatures: TNUM, noWrap: true },
    { text: l.unit, fontSize: 9, color: MUTED, margin: M(0, 0.4, 0, 0) },
    { text: l.price, fontSize: 9.5, color: TEXT, alignment: "right", fontFeatures: TNUM, noWrap: true },
    { text: l.amount, font: "SerenoMedio", bold: true, fontSize: 9.5, color: INK, alignment: "right", fontFeatures: TNUM, noWrap: true },
  ];
}

/**
 * Le colonne delle voci, uguali per tutti i capitoli: numero, quantità, unità, prezzo e importo sono
 * larghi quanto il valore più lungo di questo preventivo, tutto il resto va alla descrizione.
 */
function lineWidths(m: SerenoModel): (number | "*")[] {
  const lines = m.chapters.flatMap((c) => c.lines);
  const fit = (values: number[], min: number, max: number) => Math.ceil(Math.min(max, Math.max(min, ...values))) + 2;
  return [
    fit(lines.map((l) => numWidth(l.n, 8.5)), 9, 34),
    "*",
    fit(lines.map((l) => numWidth(l.qty, 9.5)), 20, 60),
    fit(lines.map((l) => l.unit.length * 5.2), 14, 46),
    fit(lines.map((l) => numWidth(l.price, 9.5)), 40, 100),
    fit(lines.map((l) => numWidth(l.amount, 9.5)), 46, 108),
  ];
}
const columnHead = (): TableCell[] => [th("N."), th("Descrizione"), th("Quantità", { colSpan: 2, alignment: "center" }), {}, th("Prezzo", { alignment: "right" }), th("Importo", { alignment: "right" })];

/**
 * Un capitolo: il titolo col suo subtotale e sotto le voci. Titolo e nomi delle
 * colonne sono righe di intestazione della tabella: se il capitolo continua
 * nella pagina dopo si ripetono, e non restano mai soli in fondo a una pagina.
 */
function chapterTable(c: SerenoChapter, widths: (number | "*")[], showSubtotal: boolean): Content {
  const body: TableCell[][] = [
    [
      { colSpan: 4, text: [{ text: `${c.code}   `, color: FAINT, font: "SerenoMedio" }, { text: c.title }], fontSize: 11, bold: true, color: INK },
      {}, {}, {},
      { colSpan: 2, text: showSubtotal ? c.subtotal : "", fontSize: 10.5, bold: true, color: INK, alignment: "right", fontFeatures: TNUM, noWrap: true, margin: M(0, 0.5, 0, 0) },
      {},
    ],
    columnHead(),
    ...c.lines.map(lineRow),
  ];
  return {
    table: { headerRows: 2, keepWithHeaderRows: 1, dontBreakRows: !c.long, widths, body },
    layout: {
      hLineWidth: (i: number) => (i <= 1 ? 0 : i === 2 ? 0.9 : 0.5),
      vLineWidth: () => 0,
      hLineColor: (i: number) => (i === 2 ? "#d9d7e6" : LINE),
      paddingLeft: (i: number) => (i === 0 ? 0 : COL_GAP),
      paddingRight: () => 0,
      paddingTop: (i: number) => (i === 0 ? 0 : ROW_PAD),
      paddingBottom: (i: number) => (i === 0 ? 1 : i === 1 ? 4.5 : ROW_PAD),
    },
    margin: M(0, 0, 0, 14),
  } as Content;
}

/** Modello Elegante: un elenco solo, numerato di seguito, senza capitoli. */
function flatTable(m: SerenoModel, widths: (number | "*")[]): Content {
  const lines = m.chapters.flatMap((c) => c.lines);
  const body: TableCell[][] = [columnHead(), ...lines.map(lineRow)];
  return {
    table: { headerRows: 1, keepWithHeaderRows: 1, dontBreakRows: !m.chapters.some((c) => c.long), widths, body },
    layout: {
      hLineWidth: (i: number) => (i === 0 ? 0 : i === 1 ? 0.9 : 0.5),
      vLineWidth: () => 0,
      hLineColor: (i: number) => (i === 1 ? "#d9d7e6" : LINE),
      paddingLeft: (i: number) => (i === 0 ? 0 : COL_GAP),
      paddingRight: () => 0,
      paddingTop: (i: number) => (i === 0 ? 0 : ROW_PAD),
      paddingBottom: (i: number) => (i === 0 ? 4.5 : ROW_PAD),
    },
    margin: M(0, 0, 0, 14),
  } as Content;
}

function detail(m: SerenoModel, keep: Keep): Content[] {
  if (m.chapters.length === 0) return [];
  const many = m.chapters.length > 1;
  const widths = lineWidths(m);
  // Sotto il titolo devono starci l'intestazione del primo capitolo, i nomi delle colonne e la prima voce:
  // è il blocco che pdfmake tiene unito (`keepWithHeaderRows`), e che altrimenti andrebbe da solo alla pagina dopo.
  const fixed = widths.map((w) => (w === "*" ? 0 : w));
  const descW = W - fixed.reduce((a, b) => a + b, 0) - COL_GAP * 5;
  const first = m.chapters[0]!;
  const line = first.lines[0];
  const titleH = m.template === "mariagrazia" ? 0 : linesOf(`${first.code}   ${first.title}`, 11, fixed[0]! + descW + fixed[2]! + fixed[3]! + COL_GAP * 3) * 11 * LINE_H + 1;
  const headH = 7.5 * LINE_H + ROW_PAD + 4.5;
  const rowH = line ? linesOf(line.title, 9.5, descW) * 9.5 * LINE_H * DESC_LH + (line.detail ? 2 + linesOf(line.detail, 8.5, descW) * 8.5 * LINE_H * 1.25 : 0) + ROW_PAD * 2 : 0;
  keep.set("dettaglio", titleH + headH + rowH + 3);
  return [
    heading(SECTION_DETAIL, 22, "dettaglio"),
    ...(m.template === "mariagrazia" ? [flatTable(m, widths)] : m.chapters.map((c) => chapterTable(c, widths, many))),
  ];
}

function totals(m: SerenoModel): Content {
  const w = 252;
  const barH = 40;
  const body: TableCell[][] = m.totalRows.map((r) => [
    { text: r.label, fontSize: 9.5, color: TEXT },
    { text: r.value, fontSize: 10, color: INK, alignment: "right", fontFeatures: TNUM, noWrap: true },
  ]);
  return {
    unbreakable: true,
    columns: [
      { width: "*", text: "" },
      {
        width: w,
        stack: [
          { table: { widths: ["*", "auto"], body }, layout: { ...thinRows(body.length, { top: false, bottom: false, pad: 5.5 }), paddingLeft: () => 14, paddingRight: () => 14 } },
          { canvas: [{ type: "rect", x: 0, y: 0, w, h: barH, r: 12, color: TINT }], margin: M(0, 6, 0, 0) },
          {
            relativePosition: { x: 0, y: -barH + 11 },
            table: {
              widths: ["*", "auto"],
              body: [[
                { text: m.totalLabel, font: "SerenoMedio", bold: true, fontSize: 10, color: INK, margin: M(0, 3.5, 0, 0) },
                { text: m.total, bold: true, fontSize: 14.5, color: INK, alignment: "right", fontFeatures: TNUM, noWrap: true },
              ]],
            },
            layout: { hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 14, paddingRight: () => 14, paddingTop: () => 0, paddingBottom: () => 0 },
          },
        ],
      },
    ],
    margin: M(0, 0, 0, 6),
  } as Content;
}

function incentives(m: SerenoModel): Content[] {
  if (!m.incentives) return [];
  const body: TableCell[][] = m.incentives.rows.map((r) => [
    { text: r.label, fontSize: 9, color: TEXT, lineHeight: 1.25 },
    { text: r.value, fontSize: 9.5, color: r.saving ? GREEN : INK, alignment: "right", fontFeatures: TNUM, noWrap: true },
  ]);
  body.push([
    { stack: [{ text: "Esborso immediato stimato", font: "SerenoMedio", bold: true, fontSize: 10, color: INK }, { text: "La detrazione è esclusa: si recupera in 10 anni.", fontSize: 8, color: MUTED, margin: M(0, 2, 0, 0) }] },
    { text: m.incentives.outlay, bold: true, fontSize: 11, color: GREEN, alignment: "right", fontFeatures: TNUM, noWrap: true },
  ]);
  return [{
    unbreakable: true,
    stack: [
      heading("Agevolazioni fiscali stimate"),
      { table: { widths: ["*", "auto"], body }, layout: thinRows(body.length, { top: true, bottom: true }) },
      { text: "Stima preliminare non vincolante, da confermare in sede di sopralluogo tecnico e fiscale. Le detrazioni si recuperano nella dichiarazione dei redditi.", fontSize: 8, color: MUTED, lineHeight: 1.3, margin: M(0, 6, 0, 0) },
    ],
  } as Content];
}

/** Quante righe occupa, più o meno, un elenco di testi a tutta larghezza. */
const rowsOf = (texts: string[]): number => texts.reduce((n, t) => n + linesOf(t, 9.5, W - 14), 0);

/** Un titolo col suo contenuto: se è corto (fino a una trentina di righe) resta tutto sulla stessa pagina. */
function section(title: string, content: Content[], rows: number): Content {
  return { unbreakable: rows <= 30, stack: [heading(title), ...content] } as Content;
}

const bullets = (items: string[]): Content => ({ ul: items.map((text) => ({ text, fontSize: 9.5, color: TEXT, lineHeight: 1.35, margin: M(0, 0, 0, 2.5) })), markerColor: FAINT } as Content);

function closing(m: SerenoModel): Content[] {
  const out: Content[] = [];
  if (m.payment.length > 0) {
    out.push(section("Condizioni di pagamento", [bullets(m.payment), { text: NB, fontSize: 8.5, color: MUTED, lineHeight: 1.3, margin: M(0, 5, 0, 0) }], rowsOf(m.payment) + 2));
  }
  if (m.exclusions.length > 0) out.push(section("Non incluso", [bullets(m.exclusions)], rowsOf(m.exclusions)));
  if (m.note) out.push(section("Note", [{ text: m.note, fontSize: 9.5, color: TEXT, lineHeight: 1.35 }], rowsOf([m.note])));
  return out;
}

/** Accettazione e firme: tre righe larghe quanto la loro colonna, tutte dentro i margini, mai divise fra due pagine. */
function acceptance(m: SerenoModel): Content {
  const gap = 22;
  const colW = (W - gap * 2) / 3;
  const sign = (label: string): Content => ({
    width: colW,
    stack: [rule(colW, "#bdbacd", 0.75), { text: label, fontSize: 8, color: MUTED, margin: M(0, 5, 0, 0) }],
  } as Content);
  return {
    unbreakable: true,
    stack: [
      heading("Accettazione", 22),
      { text: QUOTE_ACCEPTANCE_TEXT, fontSize: 9, color: TEXT, lineHeight: 1.35 },
      m.accepted
        ? { text: m.accepted, font: "SerenoMedio", bold: true, fontSize: 9.5, color: GREEN, margin: M(0, 10, 0, 0) }
        : { columns: [sign("Luogo e data"), sign("Firma del cliente"), sign("Firma dell'impresa")], columnGap: gap, margin: M(0, 36, 0, 0) },
    ],
  } as Content;
}

export function serenoDoc(m: SerenoModel): TDocumentDefinitions {
  /** Per ogni titolo da tenere col suo contenuto (per id): i punti che servono sotto di lui. */
  const keep: Keep = new Map();
  const tail: Content[] = [totals(m), ...incentives(m), ...closing(m)];
  const before = tail.pop();
  const footLeft = clip([m.company.name, m.company.lines.find((l) => !l.startsWith("P. IVA") && !l.startsWith("Tel.") && !l.includes("@")) ?? ""].filter(Boolean).join("  ·  "), 112);
  return {
    info: pdfInfo({ title: m.docTitle, author: m.company.name }, m.provenance),
    pageSize: "A4",
    pageMargins: [MX, MT, MX, MB],
    defaultStyle: { font: "Sereno", fontSize: 9.5, color: TEXT, fontFeatures: PLAIN },
    // «Riepilogo» e «Computo metrico estimativo» non restano soli in fondo a una pagina: se sotto il titolo non c'è
    // posto per l'inizio di quello che introduce, il titolo va a capo pagina con lui. (Gli altri titoli stanno
    // in un blocco che non si spezza. pdfmake non sa dire dove finisce una riga di tabella spostata, quindi
    // il posto che serve si stima: vedi `keep`.)
    pageBreakBefore: (node) => {
      const need = typeof node.id === "string" ? keep.get(node.id) : undefined;
      return need !== undefined && node.startPosition.top + HEADING_H + need > BODY_BOTTOM;
    },
    ...(m.draft ? { watermark: { text: "BOZZA", color: "#b9b6c9", opacity: 0.16, bold: true, italics: false, fontSize: 118, angle: -45 } } : {}),
    // Dalla seconda pagina in su: una riga sola che dice di chi è il foglio e di quale preventivo.
    header: (page: number): Content => (page === 1 ? { text: "" } : {
      margin: M(MX, 24, MX, 0),
      columns: [
        { text: clip(m.company.name, 44), font: "SerenoMedio", bold: true, fontSize: 8, color: MUTED, width: "*" },
        { text: [m.label, ` N. ${clip(m.number, 22)}`, m.client.name ? `  ·  ${clip(m.client.name, 36)}` : ""].join(""), fontSize: 8, color: MUTED, alignment: "right", width: "auto", noWrap: true },
      ],
    }),
    footer: (page: number, pages: number): Content => ({
      margin: M(MX, 16, MX, 0),
      stack: [
        rule(),
        {
          columns: [
            { text: footLeft || " ", fontSize: 7.5, color: FAINT, width: "*" },
            { text: `Pagina ${page} di ${pages}`, fontSize: 7.5, color: FAINT, alignment: "right", width: "auto", fontFeatures: TNUM },
          ],
          columnGap: 16,
          margin: M(0, 7, 0, 0),
        },
        ...(m.legal ? [{ text: m.legal, font: m.draft ? "SerenoMedio" : "Sereno", bold: m.draft, fontSize: 7, color: m.draft ? AMBER : FAINT, margin: M(0, 2.5, 0, 0) } as Content] : []),
      ],
    }),
    content: [
      ...firstPageHead(m),
      clientAndTotal(m),
      ...summary(m, keep),
      ...detail(m, keep),
      ...tail,
      // Le firme non finiscono mai da sole su una pagina: restano unite al blocco che le precede (se è corto).
      ...(before && (before as { unbreakable?: boolean }).unbreakable ? [{ unbreakable: true, stack: [before, acceptance(m)] } as Content] : [...(before ? [before] : []), acceptance(m)]),
    ],
  };
}

/** Il PDF «Sereno» di un preventivo (o del suo capitolato). Il logo arriva già letto: qui non si tocca né database né storage. */
export async function generateSerenoPdfBuffer(quote: QuoteRow, profile: ProfileRow, opts: SerenoOptions): Promise<Buffer> {
  return getPdfmake().createPdf(serenoDoc(serenoModel(quote, profile, opts))).getBuffer();
}
