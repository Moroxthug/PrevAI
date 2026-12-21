// MOTORE-1 (docs/PIANO-AZIONE.md riga 90) — la scala dei prezzi.
//
// Il modello decide voci e quantità; il prezzo di ogni voce lo mette il server, dalla prima fonte
// che ce l'ha:
//   1. dettato     l'impresa l'ha scritto nella richiesta («posa a 35 euro al metro»);
//   2. listino     il listino dell'impresa (Impostazioni → Listino);
//   3. storico     quanto l'impresa ha già fatto pagare la stessa voce in preventivi usciti
//                  (price_observations, DATI-1) e nei documenti che ha caricato;
//   4. zona        prezzi di zona: SPENTI finché il titolare non decide D30 (DATI-2, riga 93);
//   5. prezzario   il prezzario ufficiale della regione del lavoro (oggi Toscana e Puglia);
//   6. ia          la stima del modello, segnata «da controllare».
// Il modello vede le righe di riferimento con un codice (L1, S4, P12) e cita quello della riga che
// descrive lo stesso lavoro. Il numero non lo scrive lui: il server lo prende dalla riga citata,
// dopo aver controllato unità, tipo di lavoro e ordine di grandezza. Per le voci senza citazione
// resta un abbinamento per nome, stretto.
//
// Niente qui legge i dati di un'altra impresa.
import { db, priceCatalogItemsTable, priceIntelligenceTable, priceObservationsTable, type PriceOrigin, type PriceOutcome, type PriceSource } from "@workspace/db";
import { and, desc, eq, gte, isNull } from "drizzle-orm";
import { nameTokens, normalizeUnit } from "../priceCheck.js";
import { FONTI_PREZZARIO, VOCI_PREZZARIO } from "./prezzario-dati.js";

type RefSource = Extract<PriceSource, "listino" | "storico" | "zona" | "prezzario">;

export type PriceRef = {
  /** Il codice che vede il modello: L1, S3, P12. */
  code: string;
  source: RefSource;
  name: string;
  /** L'unità come è scritta nella fonte e nella sua forma unica (mq, ml, cad, corpo…). */
  unit: string;
  unitNorm: string;
  unitPrice: number;
  /** Come leggerla nell'editor: «Listino: Tinteggiatura pareti». */
  label: string;
  /** Cosa comprende o esclude: il modello la legge prima di citare la riga. */
  note?: string;
};

/** Vale la fonte col numero più basso. */
const RANK: Record<RefSource, number> = { listino: 1, storico: 2, zona: 3, prezzario: 4 };

/** Abbinamento per nome senza citazione: parole in comune ÷ parole in tutto. */
const MIN_NAME_MATCH = 0.6;
/**
 * Il modello non vede i prezzi dei riferimenti: la sua stima è indipendente, e un riferimento che
 * sta a più di tante volte (o meno di un tanto) da quella stima è un abbinamento sbagliato.
 */
const MAX_RATIO_CITED = 5;
const MAX_RATIO_REFERENCE = 4;
/** Storico: quanti mesi indietro, quante voci al modello, su quanti campioni la mediana. */
const HISTORY_MONTHS = 24;
const HISTORY_ROWS = 3000;
const RECENT_SAMPLES = 5;
const MAX_HISTORY_REFS = 60;
const MAX_CATALOG_REFS = 80;

const round2 = (n: number) => Math.round(n * 100) / 100;
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function median(nums: number[]): number {
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

// ── Tipo di lavoro ───────────────────────────────────────────────────────────

/** Il lavoro lo dice l'inizio della descrizione: «Posa pavimento, compresa la rimozione del battiscopa» è una posa. */
const head = (s: string) => fold(s).split(/[,;:(\n]|\bcompres|\binclus|\bprevi[ao]\b/)[0]!.slice(0, 90);
/** Togliere e mettere non hanno mai lo stesso prezzo: una voce di demolizione non prende il prezzo di una posa. */
const isRemoval = (s: string) => /\b(demoli\w*|rimozion\w*|rimuov\w*|smantell\w*|spicconat\w*|scrostat\w*|asportazion\w*|scavo|scavi|sbancament\w*)\b/.test(head(s));
/** Solo la posa, col materiale a parte. */
const isLayOnly = (s: string) => /\b(sola|solo)\s+(la\s+)?posa\b|\bposa\b[^.;]{0,60}\b(esclus\w*|a parte)\b[^.;]{0,30}\b(fornitur\w*|material\w*)|\bmaterial\w*\b[^.;]{0,40}\b(a parte|esclus\w*|fornit\w* dal (cliente|committente))/.test(fold(s));
/** Fornitura compresa. */
const includesSupply = (s: string) => /\bfornitura\s+e\s+(posa|messa|montaggio|installazione)|\bcompres\w*\s+(la\s+)?fornitura\b/.test(fold(s));

/** Parole diverse per lo stesso lavoro, nella forma che esce da nameTokens (senza la vocale finale). */
const SYNONYMS: Record<string, string> = {
  pittur: "tinteggiatur", pitturazion: "tinteggiatur", imbiancatur: "tinteggiatur",
  rimozion: "demolizion", smantellament: "demolizion",
  installazion: "montaggi", piastrell: "piastrell", mattonell: "piastrell",
};
/**
 * Le parole che dicono che lavoro è: quelle della prima frase («Demolizione rivestimento in
 * piastrelle delle pareti», non «compreso carico e trasporto a discarica»), nell'ordine in cui
 * compaiono e con i sinonimi ricondotti a una parola sola.
 */
function workTokens(s: string): Set<string> {
  const main = nameTokens(head(s));
  return new Set([...(main.size > 0 ? main : nameTokens(s))].map((t) => SYNONYMS[t] ?? t));
}

/**
 * Due descrizioni parlano dello stesso tipo di lavoro: la prima parola che conta di una sta
 * nell'altra («Tinteggiatura soffitto» e «Tinteggiatura pareti e soffitti»), o hanno in comune
 * almeno un terzo delle parole. «Tinteggiatura su soffitti» e «Intonaco su soffitti» no.
 */
function sameKindOfWork(a: Set<string>, b: Set<string>): boolean {
  const [headA] = a, [headB] = b;
  return (headA !== undefined && b.has(headA)) || (headB !== undefined && a.has(headB)) || nameMatch(a, b) >= 1 / 3;
}

/**
 * Il riferimento è la stessa lavorazione detta più in breve: quasi tutte le sue parole stanno
 * nella voce («Punto luce completo» copre «Punto luce completo a vista in tubo rigido»;
 * «Demolizione pavimento in piastrelle» non copre «Demolizione rivestimento in piastrelle»).
 */
function covers(line: Set<string>, ref: Set<string>): boolean {
  if (ref.size === 0) return false;
  let found = 0;
  for (const t of ref) if (line.has(t)) found++;
  return found / ref.size >= 0.75;
}

/** Parole in comune ÷ parole in tutto (0…1). */
function nameMatch(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const t of a) if (b.has(t)) shared++;
  return shared / (a.size + b.size - shared);
}

type LineToPrice = { description: string; unit: string; aiPrice: number; cited: string | null };

/** Perché un riferimento non può prezzare la voce, o null se può. */
function refMismatch(line: LineToPrice, ref: PriceRef, maxRatio: number | null): string | null {
  const unit = normalizeUnit(line.unit);
  if (!unit || !ref.unitNorm || unit !== ref.unitNorm) return "unita";
  if (!(ref.unitPrice > 0)) return "prezzo";
  const refText = `${ref.name} ${ref.note ?? ""}`;
  if (isRemoval(line.description) !== isRemoval(ref.name)) return "lavoro";
  if ((isLayOnly(refText) && includesSupply(line.description)) || (isLayOnly(line.description) && includesSupply(refText))) return "fornitura";
  if (maxRatio !== null && line.aiPrice > 0) {
    const ratio = ref.unitPrice / line.aiPrice;
    if (ratio > maxRatio || ratio < 1 / maxRatio) return "grandezza";
  }
  return null;
}

export type PricedLine = {
  unitPrice: number;
  source: Extract<PriceSource, "dettato" | "listino" | "storico" | "zona" | "prezzario" | "ia">;
  ref: PriceRef | null;
  /** La stima del modello per la stessa voce. */
  aiPrice: number;
  /** Da controllare: una stima senza nessuna fonte dietro, o il prezzo di una lavorazione solo simile. */
  check: boolean;
  /** Il modello aveva citato una riga che il server ha scartato, e perché. */
  rejected?: { code: string; reason: string };
};

const samePrice = (a: number, b: number) => Math.abs(a - b) < 0.005;

/**
 * Puro: il prezzo di una voce dalla prima fonte della scala che ce l'ha.
 * Valgono, nell'ordine della scala, la riga citata dal modello quando è la stessa lavorazione e le
 * righe con lo stesso nome. Una citazione solo somigliante (stesso tipo di lavoro, ma su un'altra
 * cosa) vale soltanto se non c'è di meglio.
 */
export function resolveLinePrice(line: LineToPrice, refs: PriceRef[], dictated: number[]): PricedLine {
  const aiPrice = line.aiPrice > 0 ? round2(line.aiPrice) : 0;
  if (aiPrice > 0 && dictated.some((d) => samePrice(d, aiPrice))) return { unitPrice: aiPrice, source: "dettato", ref: null, aiPrice, check: false };

  const tokens = workTokens(line.description);
  let best: { ref: PriceRef; score: number } | null = null;
  const consider = (ref: PriceRef, score: number) => {
    if (!best || RANK[ref.source] < RANK[best.ref.source] || (RANK[ref.source] === RANK[best.ref.source] && score > best.score)) best = { ref, score };
  };

  let loose: PriceRef | null = null;
  let rejected: PricedLine["rejected"];
  const code = (line.cited ?? "").trim().toUpperCase();
  if (code) {
    const cited = refs.find((r) => r.code === code);
    const citedTokens = cited ? workTokens(cited.name) : new Set<string>();
    const reason = !cited ? "codice" : !sameKindOfWork(tokens, citedTokens) ? "nome" : refMismatch(line, cited, MAX_RATIO_CITED);
    if (!cited || reason) rejected = { code, reason: reason! };
    else if (covers(tokens, citedTokens)) consider(cited, 0.9);
    else loose = cited;
  }

  if (tokens.size > 0) {
    for (const ref of refs) {
      const score = nameMatch(tokens, workTokens(ref.name));
      if (score < MIN_NAME_MATCH) continue;
      // Listino e storico sono prezzi dell'impresa: con lo stesso nome valgono anche lontano dalla
      // stima del modello (che per un ponteggio ha scritto 2,50 €/mq).
      if (refMismatch(line, ref, ref.source === "listino" || ref.source === "storico" ? null : MAX_RATIO_REFERENCE)) continue;
      consider(ref, score);
    }
  }

  const exact = (best as { ref: PriceRef; score: number } | null)?.ref ?? null;
  const chosen = exact ?? loose;
  if (chosen) return { unitPrice: round2(chosen.unitPrice), source: chosen.source, ref: chosen, aiPrice, check: !exact, ...(rejected ? { rejected } : null) };
  return { unitPrice: aiPrice, source: "ia", ref: null, aiPrice, check: true, ...(rejected ? { rejected } : null) };
}

// ── Fonti ────────────────────────────────────────────────────────────────────

type CatalogRow = { nome: string; um: string; prezzoUnitario: string | number; categoria?: string | null; note?: string | null };

/** Puro: il listino dell'impresa. Oltre il tetto restano le voci più vicine alla richiesta. */
export function catalogRefs(items: CatalogRow[], requestText = ""): PriceRef[] {
  let rows = items.filter((i) => Number(i.prezzoUnitario) > 0 && i.nome.trim());
  if (rows.length > MAX_CATALOG_REFS) {
    const wanted = nameTokens(requestText);
    const score = (i: CatalogRow) => { let n = 0; for (const t of nameTokens(`${i.nome} ${i.categoria ?? ""}`)) if (wanted.has(t)) n++; return n; };
    rows = rows.map((item, order) => ({ item, order, s: score(item) })).sort((a, b) => b.s - a.s || a.order - b.order).slice(0, MAX_CATALOG_REFS).map((x) => x.item);
  }
  return rows.map((i, n) => ({
    code: `L${n + 1}`, source: "listino", name: i.nome.trim(), unit: i.um, unitNorm: normalizeUnit(i.um), unitPrice: round2(Number(i.prezzoUnitario)),
    label: `Listino: ${i.nome.trim()}`, ...(i.note?.trim() ? { note: i.note.trim().slice(0, 120) } : null),
  }));
}

export type HistoryRow = { description: string; unit: string; unitPrice: string | number; origin: PriceOrigin; outcome: PriceOutcome };

/** Prezzi scelti dall'impresa: scritti, dettati, corretti, presi dal suo computo o dal suo listino. */
const OWN_ORIGINS: ReadonlySet<PriceOrigin> = new Set<PriceOrigin>(["manuale", "dettato", "ai_corretta", "documento", "listino"]);

/**
 * Puro: lo storico dell'impresa dalle righe dei preventivi usciti (le più recenti per prime).
 * Una proposta del sistema lasciata com'era (IA, prezzario, zona, storico) conta solo se il cliente
 * l'ha accettata: altrimenti il motore imparerebbe i suoi stessi numeri. I preventivi di prima di
 * DATI-1 («sconosciuta») non dicono chi ha scritto il prezzo: servono due righe uguali.
 * Le voci a corpo non hanno un prezzo unitario da riusare.
 */
export function historyRefs(rows: HistoryRow[], opts: { includeImported: boolean }): PriceRef[] {
  const groups = new Map<string, { name: string; unit: string; unitNorm: string; own: number[]; weak: number[]; order: number }>();
  rows.forEach((r, order) => {
    const price = Number(r.unitPrice);
    const unitNorm = normalizeUnit(r.unit);
    if (!(price > 0) || !unitNorm || unitNorm === "corpo") return;
    const tokens = [...nameTokens(r.description)].sort();
    if (tokens.length === 0) return;
    const own = OWN_ORIGINS.has(r.origin) || (r.origin === "import" && opts.includeImported);
    const weak = r.origin === "sconosciuta" || (r.outcome === "accettato" && (r.origin === "ai" || r.origin === "prezzario" || r.origin === "zona" || r.origin === "storico"));
    if (!own && !weak) return;
    const key = `${tokens.join(" ")}|${unitNorm}`;
    let g = groups.get(key);
    if (!g) { g = { name: r.description.trim(), unit: r.unit, unitNorm, own: [], weak: [], order }; groups.set(key, g); }
    const bucket = own ? g.own : g.weak;
    if (bucket.length < RECENT_SAMPLES) bucket.push(price);
  });
  const out: { ref: Omit<PriceRef, "code">; samples: number; order: number }[] = [];
  for (const g of groups.values()) {
    const prices = g.own.length > 0 ? g.own : g.weak.length >= 2 ? g.weak : null;
    if (!prices) continue;
    const name = g.name.split("\n")[0]!.slice(0, 110).trim();
    out.push({ ref: { source: "storico", name, unit: g.unit, unitNorm: g.unitNorm, unitPrice: round2(median(prices)), label: `I tuoi preventivi: ${name} (${prices.length === 1 ? "1 volta" : `${prices.length} volte`})` }, samples: prices.length, order: g.order });
  }
  return out.sort((a, b) => b.samples - a.samples || a.order - b.order).slice(0, MAX_HISTORY_REFS).map((x, n) => ({ ...x.ref, code: `S${n + 1}` }));
}

/** Puro: i prezzi che l'impresa ha nei documenti caricati (i suoi, non quelli dei fornitori). Proseguono la numerazione dello storico. */
export function documentRefs(rows: { workType: string; unitPrice: string | number; unit: string | null }[], startAt: number): PriceRef[] {
  const groups = new Map<string, { name: string; unit: string; unitNorm: string; prices: number[] }>();
  for (const r of rows) {
    const price = Number(r.unitPrice);
    const unitNorm = normalizeUnit(r.unit);
    if (!(price > 0) || !unitNorm || unitNorm === "corpo" || !r.workType.trim()) continue;
    const key = `${fold(r.workType.trim())}|${unitNorm}`;
    let g = groups.get(key);
    if (!g) { g = { name: r.workType.trim(), unit: r.unit ?? "", unitNorm, prices: [] }; groups.set(key, g); }
    if (g.prices.length < RECENT_SAMPLES) g.prices.push(price);
  }
  return [...groups.values()].slice(0, 30).map((g, n) => ({
    code: `S${startAt + n + 1}`, source: "storico", name: g.name.slice(0, 110), unit: g.unit, unitNorm: g.unitNorm, unitPrice: round2(median(g.prices)), label: `I tuoi documenti: ${g.name.slice(0, 110)}`,
  }));
}

/**
 * DATI-2 (riga 93): i prezzi di zona ricavati dai preventivi delle altre imprese. Spenti: mostrare
 * a un'impresa un numero calcolato sui preventivi di altre lo deve decidere il titolare (D30).
 * Il gradino c'è già nella scala: quando D30 si chiude, le righe entrano da qui.
 */
export function zoneRefs(): PriceRef[] {
  return [];
}

/** Puro: il prezzario ufficiale della regione del lavoro; niente fuori dalle regioni importate. */
export function prezzarioRefs(place: { province: string | null; region: string | null }): PriceRef[] {
  const fonte = place.region ? FONTI_PREZZARIO[place.region] : undefined;
  if (!place.region || !fonte) return [];
  const out: PriceRef[] = [];
  for (const v of VOCI_PREZZARIO) {
    const p = v.prezzi[place.region];
    if (!p) continue;
    const perProvincia = place.province ? p.province?.[place.province] : undefined;
    const unitPrice = round2(perProvincia ?? (p.min + p.max) / 2);
    const notes = [v.nota, p.varianti > 1 ? `media di ${p.varianti} varianti` : "", p.utile ? "" : "senza utile d'impresa"].filter(Boolean).join(" ");
    out.push({ code: `P${out.length + 1}`, source: "prezzario", name: v.nome, unit: v.um, unitNorm: normalizeUnit(v.um), unitPrice, label: `${fonte.nome}: ${v.nome}`, ...(notes ? { note: notes } : null) });
  }
  return out;
}

/** Tutte le righe di riferimento per un preventivo di questa impresa in questo luogo. */
export async function loadPriceRefs(p: { userId: string; place: { province: string | null; region: string | null }; requestText: string; includeImported: boolean; now?: Date }): Promise<PriceRef[]> {
  const since = new Date(p.now ?? new Date());
  since.setMonth(since.getMonth() - HISTORY_MONTHS);
  const [catalog, history, documents] = await Promise.all([
    db.select({ nome: priceCatalogItemsTable.nome, um: priceCatalogItemsTable.um, prezzoUnitario: priceCatalogItemsTable.prezzoUnitario, categoria: priceCatalogItemsTable.categoria, note: priceCatalogItemsTable.note })
      .from(priceCatalogItemsTable).where(eq(priceCatalogItemsTable.userId, p.userId)).orderBy(priceCatalogItemsTable.categoria, priceCatalogItemsTable.nome),
    db.select({ description: priceObservationsTable.description, unit: priceObservationsTable.unit, unitPrice: priceObservationsTable.unitPrice, origin: priceObservationsTable.origin, outcome: priceObservationsTable.outcome })
      .from(priceObservationsTable).where(and(eq(priceObservationsTable.userId, p.userId), gte(priceObservationsTable.quoteCreatedAt, since)))
      .orderBy(desc(priceObservationsTable.quoteCreatedAt)).limit(HISTORY_ROWS),
    db.select({ workType: priceIntelligenceTable.workType, unitPrice: priceIntelligenceTable.unitPrice, unit: priceIntelligenceTable.unit })
      .from(priceIntelligenceTable).where(and(eq(priceIntelligenceTable.userId, p.userId), isNull(priceIntelligenceTable.vendor)))
      .orderBy(desc(priceIntelligenceTable.createdAt)).limit(500),
  ]);
  const storico = historyRefs(history, { includeImported: p.includeImported });
  return [...catalogRefs(catalog, p.requestText), ...storico, ...documentRefs(documents, storico.length), ...zoneRefs(), ...prezzarioRefs(p.place)];
}

const TITLES: Record<RefSource, string> = {
  listino: "1. LISTINO DELL'IMPRESA (ha la precedenza su tutto)",
  storico: "2. LAVORAZIONI CHE L'IMPRESA HA GIÀ PREZZATO nei preventivi inviati",
  zona: "3. PREZZI DI ZONA",
  prezzario: "4. PREZZARIO UFFICIALE DELLA REGIONE (solo se la lavorazione non è nei gruppi sopra)",
};

/** Le righe di riferimento come le legge il modello; "" se non ce ne sono. */
export function refsPrompt(refs: PriceRef[]): string {
  if (refs.length === 0) return "";
  const blocks = (Object.keys(RANK) as RefSource[]).map((source) => {
    const rows = refs.filter((r) => r.source === source);
    if (rows.length === 0) return "";
    return `${TITLES[source]}\n${rows.map((r) => `${r.code} | ${r.name}${r.note ? ` (${r.note})` : ""} | ${r.unit || "—"}`).join("\n")}`;
  }).filter(Boolean);
  return `PREZZI DI RIFERIMENTO
Il sistema conosce il prezzo delle lavorazioni elencate qui sotto (codice | lavorazione | unità). Tu non lo vedi: devi solo dire quale riga corrisponde a quale voce.

COME USARLI:
- PRIMA decidi le voci che servono al lavoro richiesto, con le loro descrizioni e quantità, come se questo elenco non esistesse. Non aggiungere, togliere o cambiare voci per farle somigliare a una riga dell'elenco, e non copiare il nome della riga al posto della tua descrizione.
- POI, per ogni voce, cerca la riga che descrive LO STESSO lavoro con la STESSA unità di misura. Se c'è, scrivi il suo codice in "rif" e usa la sua unità.
- Cerca nell'ordine dei gruppi: prima il listino dell'impresa, poi le lavorazioni già prezzate, solo alla fine il prezzario. Se il listino ha la lavorazione, cita il listino anche se il prezzario ne ha una simile.
- L'elenco NON è completo: contiene solo alcune lavorazioni. Le parti del lavoro che non ci sono (es. tubazioni di adduzione e scarico, assistenze murarie, impermeabilizzazioni, trasporti) vanno comunque nel preventivo, con "rif": null. È normale che molte voci restino senza riferimento.
- Mai citare una riga per un lavoro diverso: demolire non è posare, la sola posa non è fornitura e posa, un materiale non è la sua posa, un intonaco non è una tinteggiatura.
- Se la richiesta chiede «fornitura e posa» e l'elenco ha solo la posa, il lavoro non cambia: scrivi DUE voci, la posa (con il suo "rif") e la fornitura del materiale (con "rif": null e la tua stima). Non trasformare una fornitura e posa in una «sola posa, materiale escluso» per farla somigliare all'elenco.
- In "prezzo_unitario" scrivi SEMPRE la tua stima di mercato, anche quando citi una riga.

${blocks.join("\n\n")}`;
}
