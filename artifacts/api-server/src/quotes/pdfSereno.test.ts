// DOC-1 (riga 91) — il PDF del preventivo nel look «Sereno»: che cosa si scrive (serenoModel),
// com'è impaginato (serenoDoc) e che cosa esce davvero nel file (il testo riletto con pdf-parse).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { afterEach, test } from "vitest";
import type { QuoteChapter } from "@workspace/db";

/** Il titolo di fabbrica di ieri: i preventivi già salvati ce l'hanno ancora nel database. */
const TITOLO_DI_IERI = "Analisi Economica e Computo Metrico Prezzato";
import { QUOTE_PDF_LOOK_LIVE, quotePdfLook } from "./pdfLook.js";
import { generateQuotePdfBuffer, generateCapitolatoPdfBuffer, type QuoteRow } from "./pdf.js";
import {
  eur, qty, unitLabel, pdfText, pdfLogo, quoteNumberAndDate, textWidth, balanced,
  serenoModel, serenoDoc, generateSerenoPdfBuffer, type SerenoOptions,
} from "./pdfSereno.js";

const NBSP = "\u00a0";
const round2 = (n: number) => Math.round(n * 100) / 100;

type Voce = [descrizione: string, um: string, quantita: number, prezzo: number];
const capitolo = (lettera: string, titolo: string, voci: Voce[], osservazione = "Voce ordinaria"): QuoteChapter => ({
  lettera, titolo, osservazione,
  subtotale: round2(voci.reduce((s, v) => s + v[2] * v[3], 0)),
  voci: voci.map(([descrizione, um, quantita, prezzoUnitario]) => ({ descrizione, um, quantita, prezzoUnitario, totale: round2(quantita * prezzoUnitario) })),
} as QuoteChapter);

const BAGNO: QuoteChapter[] = [
  capitolo("A", "Demolizioni", [["Rimozione di piastrelle esistenti a pavimento", "Mq", 20, 18], ["Trasporto a discarica autorizzata", "a.c.", 1, 240]]),
  capitolo("B", "Pavimenti e rivestimenti", [["Posa di piastrelle in gres porcellanato 60x60\nCompresi colla, fughe e tagli.", "MQ", 20, 38], ["Battiscopa in gres", "ml", 18, 9.5]], "Materiale scelto dal cliente"),
];

/** Un preventivo com'è nel database: 2.000,00 € di imponibile, IVA 22 %. */
function preventivo(over: Record<string, unknown> = {}): QuoteRow {
  return {
    id: "3f2a9c1e-0000-4000-8000-000000000001",
    userId: "user_1",
    status: "unlocked",
    templateId: "standard",
    rawInput: "rifare il bagno",
    numeroPreventivoData: "N° 48.2026 del 21/09/2026",
    createdAt: new Date("2026-09-20T22:30:00Z"),
    titoloPreventivoRiga1: TITOLO_DI_IERI,
    titoloPreventivoRiga2: "Rifacimento bagno – Milano (MI)",
    descrizioneGenerale: "Demolizione e rifacimento completo del bagno padronale.",
    capitoli: BAGNO,
    subtotale: "2000.00",
    sconto: null,
    ivaPercentuale: "22",
    ivaValore: "440.00",
    totale: "2440.00",
    condizioniPagamento: ["30% acconto alla firma", "70% saldo a fine lavori"],
    exclusions: [],
    note: "Preventivo valido 30 giorni",
    province: "MI",
    clientData: { nome: "Giulia Bianchi", indirizzo: "Via dei Servi 12", city: "Firenze", province: "FI", postalCode: "50122" },
    companySnapshot: { companyName: "Edilizia Rossi Srl", vatNumber: "IT01234567890", address: "Via Roma 10, 20121 Milano", phone: "02 5550 1234", email: "info@ediliziarossi.example", logoUrl: null },
    acceptedAt: null,
    acceptedByName: null,
    unlockedWithPlan: "mastro",
    ...over,
  } as unknown as QuoteRow;
}

const OPZIONI: SerenoOptions = { kind: "preventivo", draft: false, branded: false, provenance: "ai", logo: null };
const modello = (over: Record<string, unknown> = {}, opts: Partial<SerenoOptions> = {}) => serenoModel(preventivo(over), null, { ...OPZIONI, ...opts });

const { PDFParse } = createRequire(import.meta.url)("pdf-parse") as {
  PDFParse: new (opts: { data: Uint8Array }) => { getText(): Promise<{ text: string; pages: { text: string }[] }>; getInfo(): Promise<{ info?: Record<string, unknown> }>; destroy(): Promise<void> };
};
/** Il testo di un PDF, pagina per pagina, con gli spazi normalizzati. */
async function rileggi(buf: Buffer): Promise<{ pagine: string[]; tutto: string; info: Record<string, unknown> }> {
  const parser = new PDFParse({ data: new Uint8Array(buf) });
  try {
    const { pages } = await parser.getText();
    const { info } = await parser.getInfo();
    const pagine = pages.map((p) => p.text.replace(/\s+/g, " "));
    return { pagine, tutto: pagine.join(" "), info: info ?? {} };
  } finally {
    await parser.destroy().catch(() => {});
  }
}

/** Tutti i testi di un documento pdfmake, in ordine. */
function testi(node: unknown, out: string[] = []): string[] {
  if (typeof node === "string") out.push(node);
  else if (Array.isArray(node)) for (const n of node) testi(n, out);
  else if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) if (k !== "image" && k !== "canvas") testi(v, out);
  return out;
}

afterEach(() => { delete process.env.QUOTE_PDF_LOOK; });

// ── Numeri e testi ────────────────────────────────────────────────────────────

test("gli importi hanno un formato solo: punto delle migliaia sempre, simbolo dopo", () => {
  assert.equal(eur(2000), `2.000,00${NBSP}€`);
  assert.equal(eur(12800), `12.800,00${NBSP}€`);
  assert.equal(eur(0.5), `0,50${NBSP}€`);
  assert.equal(eur(1234567.891), `1.234.567,89${NBSP}€`);
  assert.equal(eur(Number.NaN), `0,00${NBSP}€`);
});

test("le quantità non hanno zeri in coda e le unità si scrivono in un modo solo", () => {
  assert.equal(qty(20), "20");
  assert.equal(qty(12.5), "12,5");
  assert.equal(qty(1250), "1.250");
  assert.equal(qty(1.234), "1,23");
  assert.equal(unitLabel("Mq"), "mq");
  assert.equal(unitLabel("MQ"), "mq");
  assert.equal(unitLabel("m2"), "m²");
  assert.equal(unitLabel("A.C."), "a.c.");
  assert.equal(unitLabel("a.c"), "a.c.", "«a corpo» si abbrevia in un modo solo");
  assert.equal(unitLabel("Pallet"), "Pallet", "un'unità che non conosciamo resta com'è stata scritta");
});

test("quello che il carattere non disegna diventa il suo equivalente o si toglie", () => {
  assert.equal(pdfText("spessore ≥ 12 cm → ok"), "spessore >= 12 cm -> ok");
  assert.equal(pdfText("120㎡ di cappotto 👍"), "120m² di cappotto ");
  assert.equal(pdfText("Ionuț Kowalski Łódź"), "Ionut Kowalski Lódz");
  assert.equal(pdfText("tubo φ 32"), "tubo Ø 32");
  assert.equal(pdfText("perché «così» costa 1.200 € – è l'offerta"), "perché «così» costa 1.200 € – è l'offerta", "l'italiano resta intatto");
  assert.equal(pdfText("riga 1\r\nriga 2"), "riga 1\nriga 2");
  assert.equal(pdfText(null), "");
});

test("il logo si accetta per quello che è davvero, non per come è dichiarato", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]).toString("base64");
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]).toString("base64");
  assert.equal(pdfLogo(`data:application/octet-stream;base64,${png}`), `data:image/png;base64,${png}`);
  assert.equal(pdfLogo(`data:image/jpg;base64,${jpeg}`), `data:image/jpeg;base64,${jpeg}`);
  assert.equal(pdfLogo(`data:image/png;base64,${Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>").toString("base64")}`), null, "un SVG dichiarato PNG resta fuori");
  assert.equal(pdfLogo(null), null);
});

test("numero e data vengono dal preventivo, in tutti e due i formati che scriviamo", () => {
  const fallback = { id: "3f2a9c1e-0000", createdAt: new Date("2026-01-05T10:00:00Z") };
  const a = quoteNumberAndDate("N° 48.2026 del 21/09/2026", fallback);
  assert.equal(a.number, "48.2026");
  assert.equal(a.date.toISOString().slice(0, 10), "2026-09-21");
  const b = quoteNumberAndDate("No. 12.2026 - 21/09/2026", fallback);
  assert.equal(b.number, "12.2026");
  assert.equal(b.date.toISOString().slice(0, 10), "2026-09-21");
  assert.equal(quoteNumberAndDate("Preventivo 7/2026", fallback).number, "7/2026");
  assert.equal(quoteNumberAndDate("RIF-2026-A", fallback).number, "RIF-2026-A", "un numero scritto a mano resta com'è");
  assert.equal(quoteNumberAndDate("RIF-2026-A", fallback).date, fallback.createdAt, "senza data nel testo vale quella di creazione");
  assert.equal(quoteNumberAndDate("", fallback).number, "3F2A");
});

test("la stima della larghezza di un testo cresce col testo e col corpo", () => {
  assert.ok(textWidth("Posa di piastrelle", 9.5) > textWidth("Posa", 9.5));
  assert.ok(textWidth("Posa di piastrelle", 12) > textWidth("Posa di piastrelle", 9.5));
  assert.ok(textWidth("iiii", 10) < textWidth("mmmm", 10));
});

// ── Che cosa si scrive ────────────────────────────────────────────────────────

test("numero, data e totali: le date sono quelle del preventivo", () => {
  const m = modello();
  assert.equal(m.label, "Preventivo");
  assert.equal(m.number, "48.2026");
  assert.equal(m.date, "21 settembre 2026");
  assert.equal(m.total, `2.440,00${NBSP}€`);
  assert.equal(m.totalLabel, "Totale IVA inclusa");
  assert.deepEqual(m.totalRows, [{ label: "Imponibile", value: `2.000,00${NBSP}€` }, { label: "IVA 22 %", value: `440,00${NBSP}€` }]);
  const oggi = new Date().toLocaleDateString("it-IT");
  assert.ok(!testi(serenoDoc(m).content).some((t) => t.includes(oggi)), "il giorno in cui si scarica il PDF non si stampa");
});

test("nessun riquadro: il totale è scritto una volta sola, coi totali, e nel PDF non c'è un rettangolo", () => {
  // Il titolare ha tolto il riquadro arrotondato col totale in prima pagina e quello in fondo («fuori posto e inutile»).
  const m = modello();
  const doc = serenoDoc(m);
  const scritto = testi(doc.content);
  assert.equal(scritto.filter((t) => t === m.total).length, 1, "il totale non si ripete in prima pagina");
  assert.ok(!scritto.some((t) => /valido fino al/i.test(t)), "nessuna scadenza calcolata: la validità è quella scritta nella nota");
  const disegni: string[] = [];
  JSON.stringify(doc.content, (k, v) => { if (k === "type" && typeof v === "string") disegni.push(v); return v as unknown; });
  assert.deepEqual([...new Set(disegni)], ["line"], "solo righe: niente rettangoli, niente angoli arrotondati");
  assert.ok(!JSON.stringify(doc.content).includes("fillColor"), "nessuna cella colorata");
  assert.ok(scritto.includes("SPETT.LE"), "il cliente è introdotto come nel PDF di sempre");
  assert.ok(!scritto.includes("CLIENTE"));
});

test("il titolo: «Preventivo», non «computo metrico prezzato»; sotto, piccolo, il titolo del lavoro", () => {
  const m = modello();
  assert.equal(m.documentTitle, "Preventivo", "il titolo di fabbrica non dice che documento è: un preventivo è un preventivo");
  assert.equal(m.jobTitle, "Rifacimento bagno – Milano (MI)");
  const doc = serenoDoc(m);
  const scritto = testi(doc.content);
  const maiuscolo = "PREVENTIVO";
  assert.ok(!scritto.some((t) => /computo metrico/i.test(t)), "«computo metrico» non compare da nessuna parte");
  assert.equal(scritto.filter((t) => t.toUpperCase() === maiuscolo).length, 1, "«Preventivo» è scritto una volta: al centro, non anche in alto a destra");
  assert.ok(testi(serenoDoc(modello({ titoloPreventivoRiga1: "Offerta Commerciale" })).content).includes("PREVENTIVO"), "con un titolo scritto dall'impresa il nome del documento resta in alto a destra");
  assert.ok(scritto.indexOf(maiuscolo) >= 0 && scritto.indexOf(maiuscolo) < scritto.indexOf(m.jobTitle), "prima il titolo del documento, in maiuscolo, poi quello del lavoro");
  const titolo = trova(doc.content, (n) => n.text === maiuscolo)!;
  const lavoro = trova(doc.content, (n) => n.text === m.jobTitle)!;
  assert.equal(titolo.alignment, "center");
  assert.equal(lavoro.alignment, "center");
  assert.ok((lavoro.fontSize as number) < (titolo.fontSize as number) && (titolo.fontSize as number) <= 12, "niente titolone: il titolo del lavoro è più piccolo di quello del documento");
  assert.ok(!scritto.includes("Demolizione e rifacimento completo del bagno padronale."), "la descrizione generale non si stampa, come nel PDF di sempre");
  assert.equal(modello({ titoloPreventivoRiga1: "Offerta Commerciale" }).documentTitle, "Offerta Commerciale");
  assert.equal(modello({ titoloPreventivoRiga1: "Offerta per il condominio" }).documentTitle, "Offerta per il condominio");
  assert.equal(modello({ titoloPreventivoRiga1: "" }).documentTitle, "Preventivo");
  assert.equal(modello({ titoloPreventivoRiga1: "Project Quote & Itemized Estimate" }).documentTitle, "Preventivo");
  assert.equal(modello({ titoloPreventivoRiga1: "COMPUTO METRICO ESTIMATIVO" }).documentTitle, "Preventivo", "anche il titolo che l'IA scrive quando non sa cosa mettere");
  assert.equal(modello({ titoloPreventivoRiga1: "Preventivo" }).documentTitle, "Preventivo", "il titolo dei preventivi nuovi");
  assert.equal(modello({ titoloPreventivoRiga1: TITOLO_DI_IERI }, { kind: "capitolato" }).documentTitle, "Capitolato tecnico");
  assert.equal(modello({ titoloPreventivoRiga1: "Preventivo" }, { kind: "capitolato" }).documentTitle, "Capitolato tecnico");
  const senzaLavoro = modello({ titoloPreventivoRiga2: "" });
  assert.equal(senzaLavoro.documentTitle, "Preventivo", "senza un titolo del lavoro resta il titolo del documento");
  assert.equal(senzaLavoro.jobTitle, "");
  assert.equal(modello({ titoloPreventivoRiga2: "Intervento di fabbro – [Comune] ([Prov])" }).jobTitle, "Intervento di fabbro", "il segnaposto dei preventivi vecchi non si stampa");
  assert.equal(modello({ titoloPreventivoRiga1: "Offerta Commerciale", titoloPreventivoRiga2: "offerta commerciale" }).jobTitle, "", "un titolo del lavoro uguale a quello del documento non si ripete");
});

test("il modello scelto nell'editor si vede nel PDF", () => {
  const standard = modello();
  assert.deepEqual(standard.chapters.map((c) => c.code), ["A", "B"]);
  assert.deepEqual(standard.chapters.flatMap((c) => c.lines.map((l) => l.n)), ["1", "2", "1", "2"]);
  const professionale = modello({ templateId: "arosio" });
  assert.deepEqual(professionale.chapters.map((c) => c.code), ["01", "02"]);
  assert.deepEqual(professionale.chapters.flatMap((c) => c.lines.map((l) => l.n)), ["1.1", "1.2", "2.1", "2.2"]);
  const elegante = modello({ templateId: "mariagrazia" });
  assert.equal(elegante.label, "Preventivo", "è un preventivo anche col modello Elegante");
  assert.deepEqual(elegante.chapters.flatMap((c) => c.lines.map((l) => l.n)), ["1", "2", "3", "4"]);
  const docElegante = testi(serenoDoc(elegante).content);
  assert.ok(!docElegante.includes("Riepilogo"), "l'elenco unico non ha riepilogo per capitoli");
  assert.ok(!docElegante.includes("Dettaglio dei lavori"), "e sopra l'elenco non c'è un titolo, come nel foglio dell'editor");
  const docStandard = testi(serenoDoc(standard).content);
  assert.ok(docStandard.includes("Riepilogo") && docStandard.includes("Dettaglio dei lavori"));
  assert.equal(modello({ templateId: "inventato" }).template, "standard");
});

test("le voci: unità in minuscolo, prima riga come titolo, importi in un formato solo", () => {
  const [a, b] = modello().chapters;
  assert.deepEqual(a!.lines[0], { n: "1", title: "Rimozione di piastrelle esistenti a pavimento", detail: "", qty: "20", unit: "mq", price: `18,00${NBSP}€`, amount: `360,00${NBSP}€` });
  assert.equal(b!.lines[0]!.title, "Posa di piastrelle in gres porcellanato 60x60");
  assert.equal(b!.lines[0]!.detail, "Compresi colla, fughe e tagli.");
  assert.equal(b!.lines[0]!.unit, "mq");
  assert.equal(a!.note, "", "«Voce ordinaria» è un riempitivo: non si stampa");
  assert.equal(b!.note, "Materiale scelto dal cliente");
});

test("una voce col titolo e la descrizione da capitolato: restano tutti e due, il titolo in evidenza", () => {
  const capitolatoTesto = "Demolizione e rimozione di pavimentazione esistente in piastrelle ceramiche compreso il distacco mediante scalpellatura meccanica e la rimozione del massetto di allettamento per uno spessore medio di 5 cm. Compresi il carico, il trasporto e lo smaltimento del materiale di risulta presso discarica autorizzata secondo D.Lgs. 152/2006. Esclusi lavori di ripristino strutturale del sottofondo e impermeabilizzazioni.";
  const m = modello({ templateId: "arosio", capitoli: [capitolo("A", "Demolizioni", [["Demolizione pavimento\n" + capitolatoTesto, "mq", 20, 28], [capitolatoTesto, "mq", 20, 28]])] });
  const [conTitolo, soloTesto] = m.chapters[0]!.lines;
  assert.equal(conTitolo!.title, "Demolizione pavimento");
  assert.equal(conTitolo!.detail, capitolatoTesto, "la descrizione da capitolato resta intera, sotto il titolo della voce");
  assert.equal(soloTesto!.title, capitolatoTesto, "una voce scritta in un paragrafo solo resta com'è");
  assert.equal(soloTesto!.detail, "");
  const cella = trova(serenoDoc(m).content, (n) => Array.isArray(n.stack) && testi(n.stack)[0] === "Demolizione pavimento")!.stack as { text: string; bold?: boolean; fontSize: number }[];
  assert.equal(cella[0]!.bold, true, "il titolo della voce è in grassetto");
  assert.equal(cella[1]!.text, capitolatoTesto);
  assert.ok(cella[1]!.fontSize >= 8.5, "il capitolato si legge: non più piccolo di 8,5 (nel PDF di prima era 7)");
});

test("un titolo del lavoro su due righe le prende lunghe uguali; corto, resta com'è", () => {
  assert.equal(balanced("Rifacimento bagno – Milano (MI)", 10, 500), "Rifacimento bagno – Milano (MI)");
  const lungo = "Intervento di Allestimento cantiere, montaggio strutture, stonacatura, intonacatura e rinforzo muro – Milano (MI)";
  const [a, b, ...altro] = balanced(lungo, 10, 503).split("\n");
  assert.equal(altro.length, 0);
  assert.equal(`${a} ${b}`, lungo, "non cambia una parola");
  assert.ok(Math.abs(a!.length - b!.length) < 20, `righe sbilanciate: «${a}» / «${b}»`);
  assert.ok(!b!.startsWith("–"), "il trattino del luogo non apre la seconda riga");
});

test("sconto e operazione senza IVA", () => {
  const m = modello({ sconto: { percentuale: 5, importoScontato: 1900 }, ivaPercentuale: "0", ivaValore: "0", totale: "1900.00" });
  assert.deepEqual(m.totalRows, [
    { label: "Imponibile", value: `2.000,00${NBSP}€` },
    { label: "Sconto 5 %", value: `−${NBSP}100,00${NBSP}€` },
    { label: "Imponibile scontato", value: `1.900,00${NBSP}€` },
    { label: "Operazione senza IVA", value: "" },
  ]);
  assert.equal(m.totalLabel, "Totale");
  assert.equal(m.total, `1.900,00${NBSP}€`);
});

test("niente frasi in maiuscolo: le condizioni restano come sono state scritte", () => {
  const m = modello({ condizioniPagamento: ["30% acconto alla firma", "  ", "70% saldo a fine lavori"], exclusions: ["Ponteggi"] });
  assert.deepEqual(m.payment, ["30% acconto alla firma", "70% saldo a fine lavori"]);
  assert.deepEqual(m.exclusions, ["Ponteggi"]);
  const scritto = testi(serenoDoc(m).content);
  assert.ok(scritto.includes("Ogni lavorazione richiesta e non inclusa nel presente preventivo sarà oggetto di preventivazione e pagamento separati."));
  // Le sole scritte in maiuscolo sono le etichette piccole (SPETT.LE) e il titolo del documento,
  // che è in maiuscolo anche nel PDF di sempre e nel foglio dell'editor: mai una frase.
  const titolo = m.documentTitle.toLocaleUpperCase("it-IT");
  for (const t of scritto) assert.ok(t === titolo || !/^[^a-zà-ù]*[A-ZÀ-Ù][^a-zà-ù]{24,}$/.test(t), `frase tutta in maiuscolo: ${t}`);
});

test("la nota si stampa com'è, anche quando dice solo la validità; le sezioni hanno i nomi del PDF di sempre", () => {
  assert.equal(modello().note, "Preventivo valido 30 giorni");
  assert.equal(modello({ note: "  " }).note, "");
  const scritto = testi(serenoDoc(modello({ exclusions: ["Ponteggi"] })).content);
  assert.ok(scritto.includes("Preventivo valido 30 giorni"));
  for (const nome of ["Condizioni di pagamento", "Non incluso", "Nota", "Accettazione del preventivo", "Data e luogo", "Firma del cliente", "Firma dell'impresa"]) {
    assert.ok(scritto.includes(nome), `manca «${nome}»`);
  }
});

test("la riga a piè di pagina: bozza, marchio sul piano gratuito, marcatura IA", () => {
  assert.equal(modello({}, { draft: true, branded: true }).legal, "Documento provvisorio – non valido ai fini contrattuali");
  assert.equal(modello({}, { branded: true }).legal, "Documento generato con PrevAI · contenuto elaborato con intelligenza artificiale e verificato dall'impresa");
  assert.equal(modello({}, { branded: true, provenance: "none" }).legal, "Documento generato con PrevAI");
  assert.equal(modello().legal, "Contenuto elaborato con intelligenza artificiale e verificato dall'impresa");
  assert.equal(modello({}, { provenance: "none" }).legal, "");
});

test("capitolato e preventivo accettato online", () => {
  assert.equal(modello({}, { kind: "capitolato" }).label, "Capitolato tecnico");
  assert.equal(modello().accepted, null);
  const m = modello({ acceptedAt: new Date("2026-09-25T09:00:00Z"), acceptedByName: "Giulia Bianchi" });
  assert.equal(m.accepted, "Accettato online da Giulia Bianchi il 25 settembre 2026");
  const scritto = testi(serenoDoc(m).content);
  assert.ok(scritto.includes(m.accepted!));
  assert.ok(!scritto.includes("Firma del cliente"), "accettato online: niente righe per la firma");
});

// ── Com'è impaginato ──────────────────────────────────────────────────────────

/** Il primo nodo (in profondità) che soddisfa `ok`. */
function trova(node: unknown, ok: (n: Record<string, unknown>) => boolean): Record<string, unknown> | null {
  if (Array.isArray(node)) { for (const n of node) { const r = trova(n, ok); if (r) return r; } return null; }
  if (!node || typeof node !== "object") return null;
  const n = node as Record<string, unknown>;
  if (ok(n)) return n;
  for (const v of Object.values(n)) { const r = trova(v, ok); if (r) return r; }
  return null;
}

test("le tre firme stanno dentro i margini e non si dividono fra due pagine", () => {
  const doc = serenoDoc(modello());
  const [left, , right] = doc.pageMargins as number[];
  const larghezza = 595.28 - left! - right!;
  const firme = trova(doc.content, (n) => Array.isArray(n.columns) && testi(n.columns).includes("Firma del cliente"))!;
  const colonne = firme.columns as { width: number }[];
  assert.equal(colonne.length, 3);
  const occupato = colonne.reduce((s, c) => s + c.width, 0) + (firme.columnGap as number) * 2;
  assert.ok(occupato <= larghezza + 0.01, `le firme occupano ${occupato} punti su ${larghezza}`);
  const blocco = trova(doc.content, (n) => n.unbreakable === true && testi(n).includes("Firma del cliente"));
  assert.ok(blocco, "le firme stanno in un blocco che non si spezza");
  assert.ok(testi(blocco).includes("Nota"), "e restano unite alla sezione che le precede: mai da sole su una pagina");
});

test("una voce non si spezza fra due pagine e l'intestazione del capitolo non resta sola", () => {
  const doc = serenoDoc(modello());
  const tabella = trova(doc.content, (n) => !!n.table && testi(n).includes("Descrizione"))!.table as { headerRows: number; keepWithHeaderRows: number; dontBreakRows: boolean; widths: unknown[] };
  assert.equal(tabella.headerRows, 2, "titolo del capitolo e nomi delle colonne si ripetono se il capitolo continua");
  assert.equal(tabella.keepWithHeaderRows, 1);
  assert.equal(tabella.dontBreakRows, true);
  // Una descrizione più lunga di una pagina deve potersi spezzare, altrimenti non si vedrebbe.
  const lunga = serenoDoc(modello({ capitoli: [capitolo("A", "Relazione", [["Parola ".repeat(400), "a.c.", 1, 100]])] }));
  assert.equal((trova(lunga.content, (n) => !!n.table && testi(n).includes("Descrizione"))!.table as { dontBreakRows: boolean }).dontBreakRows, false);
  assert.equal(typeof doc.pageBreakBefore, "function", "«Riepilogo» e «Dettaglio dei lavori» non restano soli in fondo a una pagina");
});

test("un carattere solo per lettere e numeri, bozza con la filigrana", () => {
  const doc = serenoDoc(modello());
  assert.equal((doc.defaultStyle as { font: string }).font, "Sereno");
  const fonts = new Set<string>();
  JSON.stringify(doc.content, (k, v) => { if (k === "font") fonts.add(v as string); return v as unknown; });
  assert.deepEqual([...fonts].sort(), ["SerenoMedio"], "oltre al carattere di base c'è solo il suo peso medio");
  assert.equal(doc.watermark, undefined);
  assert.equal((serenoDoc(modello({}, { draft: true })).watermark as { text: string }).text, "BOZZA");
});

// ── Che cosa esce nel file ────────────────────────────────────────────────────

/** Disegnare un PDF vero prende un secondo o due; quando girano tutte le prove insieme, di più. */
const RENDER_MS = 60_000;

test("il PDF vero: titolo, cliente, totale una volta sola, testo che si può cercare, marcatura IA", async () => {
  const buf = await generateSerenoPdfBuffer(preventivo(), null, OPZIONI);
  assert.equal(buf.subarray(0, 5).toString("latin1"), "%PDF-");
  const { pagine, tutto, info } = await rileggi(buf);
  assert.match(tutto, /Totale IVA inclusa/i);
  assert.equal(tutto.split("2.440,00 €").length - 1, 1, "il totale è scritto una volta sola");
  assert.ok(!/Valido fino al/.test(tutto));
  assert.match(tutto, /Nota Preventivo valido 30 giorni/);
  assert.match(pagine[0]!, /SPETT\.LE\s+Giulia Bianchi/);
  assert.match(pagine[0]!, /N\. 48\.2026/);
  assert.match(tutto, /saldo a fine lavori/, "«fi» resta due lettere: in Firefox si trova e si copia");
  assert.match(tutto, /Firma del cliente/);
  assert.ok(!/\d{4,},\d{2}/.test(tutto), "nessun importo senza il punto delle migliaia");
  assert.match(pagine[0]!, /PREVENTIVO\s+Rifacimento bagno/, "titolo del documento e titolo del lavoro, uno sotto l'altro");
  assert.ok(!/computo metrico/i.test(tutto), "un preventivo non si chiama computo metrico");
  assert.ok(!/Demolizione e rifacimento completo del bagno padronale/.test(tutto), "la descrizione generale non si stampa");
  assert.match(tutto, /Riepilogo/);
  assert.match(tutto, /Dettaglio dei lavori/);
  assert.match(tutto, /Accettazione del preventivo/);
  assert.match(String(info.Keywords ?? ""), /AI Act art\. 50/);
  assert.match(tutto, /intelligenza artificiale/);
  assert.match(tutto, new RegExp(`Pagina 1 di ${pagine.length}`));
}, RENDER_MS);

test("il PDF vero con i tre modelli, il capitolato, la bozza e un testo difficile", async () => {
  for (const templateId of ["standard", "arosio", "mariagrazia"]) {
    const { tutto } = await rileggi(await generateSerenoPdfBuffer(preventivo({ templateId }), null, OPZIONI));
    assert.equal(/Dettaglio dei lavori/.test(tutto), templateId !== "mariagrazia", templateId);
    assert.ok(!/computo metrico/i.test(tutto), templateId);
    assert.match(tutto, /2\.440,00 €/, templateId);
  }
  const capitolato = await rileggi(await generateSerenoPdfBuffer(preventivo(), null, { ...OPZIONI, kind: "capitolato" }));
  assert.match(capitolato.pagine[0]!, /CAPITOLATO TECNICO/);
  const bozza = await rileggi(await generateSerenoPdfBuffer(preventivo({ status: "draft" }), null, { ...OPZIONI, draft: true }));
  assert.match(bozza.tutto, /Documento provvisorio/);
  const difficile = preventivo({
    capitoli: [capitolo("A", "Cappotto", [["Cappotto termico ≥ 12 cm → facciata nord 👍 ㎡", "mq", 1250.5, 987.65], ["Relazione. " + "Descrizione molto lunga della lavorazione. ".repeat(120), "a forfait", 1, 150]])],
    subtotale: "1235206.33", ivaValore: "271745.39", totale: "1506951.72",
    clientData: { nome: "Amministrazione Condominiale Studio Associato Bianchi Verdi Neri & Partners" },
  });
  const { pagine, tutto } = await rileggi(await generateSerenoPdfBuffer(difficile, null, OPZIONI));
  assert.ok(pagine.length >= 2, "la voce lunghissima va su più pagine invece di sparire");
  assert.match(tutto, /1\.506\.951,72 €/);
  assert.match(tutto, />= 12 cm -> facciata nord/);
}, RENDER_MS);

// ── L'interruttore ────────────────────────────────────────────────────────────

test("in produzione resta il PDF di sempre finché il titolare non dà il via", () => {
  // Riga 91 del piano: il nuovo PDF va in linea solo col sì del titolare. Quel giorno si cambia
  // QUOTE_PDF_LOOK_LIVE in quotes/pdfLook.ts e, insieme, questa riga.
  assert.equal(QUOTE_PDF_LOOK_LIVE, "classico");
  assert.equal(quotePdfLook(), QUOTE_PDF_LOOK_LIVE);
  process.env.QUOTE_PDF_LOOK = "sereno";
  assert.equal(quotePdfLook(), "sereno");
  process.env.QUOTE_PDF_LOOK = "classico";
  assert.equal(quotePdfLook(), "classico");
  process.env.QUOTE_PDF_LOOK = "altro";
  assert.equal(quotePdfLook(), QUOTE_PDF_LOOK_LIVE);
});

test("le stesse due funzioni di sempre danno il PDF vecchio o il nuovo secondo l'interruttore", async () => {
  const vecchio = await rileggi(await generateQuotePdfBuffer(preventivo(), null, false));
  assert.match(vecchio.tutto, /2\. COMPUTO METRICO ESTIMATIVO/);
  assert.ok(!/Dettaglio dei lavori/.test(vecchio.tutto));

  process.env.QUOTE_PDF_LOOK = "sereno";
  const nuovo = await rileggi(await generateQuotePdfBuffer(preventivo(), null, false));
  assert.match(nuovo.tutto, /Dettaglio dei lavori/);
  assert.ok(!/2\. COMPUTO METRICO ESTIMATIVO/.test(nuovo.tutto));
  assert.ok(!/Documento provvisorio/.test(nuovo.tutto));
  const bozza = await rileggi(await generateQuotePdfBuffer(preventivo(), null, true));
  assert.match(bozza.tutto, /Documento provvisorio/, "la filigrana segue lo stesso parametro di prima");
  const capitolato = await rileggi(await generateCapitolatoPdfBuffer(preventivo({ status: "draft" }), null));
  assert.match(capitolato.pagine[0]!, /CAPITOLATO TECNICO/);
  assert.match(capitolato.tutto, /Documento provvisorio/, "il capitolato di un preventivo non sbloccato resta una bozza");
}, RENDER_MS);

// 2026-12-27 — il titolare: «non è un computo metrico prezzato ma un semplice preventivo». Vale anche per il PDF in linea.
test("il PDF di sempre: «PREVENTIVO» al posto del titolo di fabbrica, anche sui preventivi già salvati", async () => {
  // Il preventivo di prova ha ancora nel campo il titolo di ieri, come le righe già nel database.
  assert.equal(preventivo().titoloPreventivoRiga1, TITOLO_DI_IERI);
  const salvato = await rileggi(await generateQuotePdfBuffer(preventivo(), null, false));
  assert.match(salvato.pagine[0]!, /PREVENTIVO\s+Rifacimento bagno/);
  assert.ok(!/COMPUTO METRICO PREZZATO/i.test(salvato.tutto), "il titolo di fabbrica non si stampa più");
  assert.ok(!/ANALISI ECONOMICA/i.test(String(salvato.info.Title ?? "")), "nemmeno nel titolo del file");
  const nuovo = await rileggi(await generateQuotePdfBuffer(preventivo({ titoloPreventivoRiga1: "Preventivo" }), null, false));
  assert.match(nuovo.pagine[0]!, /PREVENTIVO\s+Rifacimento bagno/);
  const senza = await rileggi(await generateQuotePdfBuffer(preventivo({ titoloPreventivoRiga1: null }), null, false));
  assert.match(senza.pagine[0]!, /PREVENTIVO\s+Rifacimento bagno/);
  // Il titolo scritto dall'impresa resta il suo.
  const suo = await rileggi(await generateQuotePdfBuffer(preventivo({ titoloPreventivoRiga1: "Offerta per il condominio" }), null, false));
  assert.match(suo.pagine[0]!, /OFFERTA PER IL CONDOMINIO\s+Rifacimento bagno/);
  const capitolato = await rileggi(await generateCapitolatoPdfBuffer(preventivo(), null));
  assert.ok(!/COMPUTO METRICO PREZZATO/i.test(capitolato.tutto), "nemmeno sul capitolato");
}, RENDER_MS);
