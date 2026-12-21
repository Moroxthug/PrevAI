// DATI-1 (riga 89) — la parte pura della cattura dei prezzi: quali voci hanno un prezzo, quale voce
// finale era quale voce proposta, da dove viene ogni prezzo, dove si fa il lavoro, la fascia
// d'importo e l'esito del preventivo.
import assert from "node:assert/strict";
import { test } from "vitest";
import type { QuoteChapter } from "@workspace/db";
import { flattenLines, matchLines, classifyLines, amountsInRequest, jobPlace, sizeBand, quoteOutcome } from "./priceCapture.js";

const chapter = (titolo: string, voci: [string, string, number, number][]): QuoteChapter => ({
  lettera: "A", titolo, subtotale: 0,
  voci: voci.map(([descrizione, um, quantita, prezzoUnitario]) => ({ descrizione, um, quantita, prezzoUnitario, totale: quantita * prezzoUnitario })),
});

const proposta = [
  chapter("Demolizioni", [["Rimozione piastrelle esistenti", "mq", 20, 18], ["Trasporto macerie in discarica", "a corpo", 1, 250]]),
  chapter("Finiture", [["Posa piastrelle gres 60x60", "mq", 20, 45], ["Tinteggiatura pareti", "mq", 80, 9]]),
];

test("priceCapture — solo le voci con un prezzo, con la loro posizione", () => {
  const lines = flattenLines([
    chapter("Demolizioni", [["Rimozione piastrelle", "m²", 20, 18], ["Sopralluogo", "a corpo", 1, 0]]),
    chapter("Finiture", [["Tinteggiatura", "mq", 80, 9]]),
  ]);
  assert.deepEqual(lines.map((l) => [l.chapterIndex, l.lineIndex, l.chapterTitle, l.unit, l.unitRaw, l.unitPrice]), [
    [0, 0, "Demolizioni", "mq", "m²", 18],
    [1, 0, "Finiture", "mq", "mq", 9],
  ]);
  assert.deepEqual(flattenLines(null), []);
  assert.deepEqual(flattenLines([{ titolo: "Vuoto" }]), []);
});

test("priceCapture — i preventivi importati si leggono dalle righe semplici", () => {
  const lines = flattenLines([], [{ descrizione: "Rifacimento bagno", quantita: 1, unita: "pz", prezzoUnitario: 4200, totale: 4200 }, { descrizione: "Nota", quantita: 1, unita: "pz", prezzoUnitario: 0, totale: 0 }]);
  assert.equal(lines.length, 1);
  assert.equal(lines[0]!.unit, "cad");
  assert.equal(lines[0]!.unitPrice, 4200);
});

test("priceCapture — abbinamento: uguale, simile, rinominata, aggiunta", () => {
  const original = flattenLines(proposta);
  const final = flattenLines([
    chapter("Demolizioni", [["Rimozione piastrelle esistenti", "mq", 20, 22], ["Smaltimento", "a corpo", 1, 250]]),
    chapter("Finiture", [["Fornitura e posa di piastrelle in gres 60x60 rettificato", "mq", 20, 48], ["Tinteggiatura pareti", "mq", 80, 9], ["Battiscopa in legno", "ml", 30, 12]]),
  ]);
  // stessa descrizione; stesso prezzo e unità (rinominata); descrizione simile; uguale; nuova
  assert.deepEqual(matchLines(final, original), [0, 1, 2, 3, null]);
});

test("priceCapture — due voci con lo stesso nome restano ognuna al suo posto", () => {
  const original = flattenLines([chapter("Bagno 1", [["Posa sanitari", "cad", 3, 120]]), chapter("Bagno 2", [["Posa sanitari", "cad", 3, 140]])]);
  const final = flattenLines([chapter("Bagno 1", [["Posa sanitari", "cad", 3, 120]]), chapter("Bagno 2", [["Posa sanitari", "cad", 3, 160]])]);
  assert.deepEqual(matchLines(final, original), [0, 1]);
  const origins = classifyLines(final, { kind: "ia", lines: original }, [], "sconosciuta").map((l) => [l.origin, l.proposedUnitPrice]);
  assert.deepEqual(origins, [["ai", 120], ["ai_corretta", 140]]);
});

test("priceCapture — un'unità diversa non è la stessa voce", () => {
  const original = flattenLines([chapter("A", [["Scavo a sezione obbligata", "mc", 10, 30]])]);
  const final = flattenLines([chapter("A", [["Scavo a sezione obbligata", "ml", 10, 30]])]);
  assert.deepEqual(matchLines(final, original), [null]);
});

test("priceCapture — da dove viene il prezzo di ogni voce", () => {
  const final = flattenLines([
    chapter("Demolizioni", [["Rimozione piastrelle esistenti", "mq", 20, 22], ["Trasporto macerie in discarica", "a corpo", 1, 250]]),
    chapter("Finiture", [["Posa piastrelle gres 60x60", "mq", 20, 45], ["Tinteggiatura pareti", "mq", 80, 10], ["Battiscopa in legno", "ml", 30, 12]]),
  ]);
  const classified = classifyLines(
    final,
    { kind: "ia", lines: flattenLines(proposta) },
    [{ name: "Tinteggiatura pareti", unit: "mq", unitPrice: 10 }, { name: "Rasatura", unit: "mq", unitPrice: 22 }],
    "sconosciuta",
    [45],
  );
  assert.deepEqual(classified.map((l) => [l.description, l.origin, l.proposedUnitPrice]), [
    ["Rimozione piastrelle esistenti", "ai_corretta", 18], // proposto 18, l'impresa ha messo 22 (22 nel listino è un'altra voce)
    ["Trasporto macerie in discarica", "ai", 250],
    ["Posa piastrelle gres 60x60", "dettato", 45], // 45 € era nella richiesta
    ["Tinteggiatura pareti", "listino", 9], // portata al prezzo del listino
    ["Battiscopa in legno", "manuale", null], // aggiunta dall'impresa
  ]);
});

test("priceCapture — il computo dell'impresa è già un prezzo suo", () => {
  const final = flattenLines([chapter("Opere", [["Rimozione piastrelle esistenti", "mq", 20, 18], ["Trasporto macerie in discarica", "a corpo", 1, 300]])]);
  const classified = classifyLines(final, { kind: "documento", lines: flattenLines(proposta) }, [], "sconosciuta");
  assert.deepEqual(classified.map((l) => l.origin), ["documento", "manuale"]);
  // la stima fissa del sistema vale come una proposta dell'IA
  assert.deepEqual(classifyLines(final, { kind: "stima", lines: flattenLines(proposta) }, [], "sconosciuta").map((l) => l.origin), ["ai", "ai_corretta"]);
});

test("priceCapture — senza originale: a mano, importato, prima di DATI-1", () => {
  const final = flattenLines([chapter("Opere", [["Posa parquet", "mq", 30, 35], ["Levigatura", "mq", 30, 14]])]);
  const catalog = [{ name: "Levigatura", unit: "mq", unitPrice: 14 }];
  assert.deepEqual(classifyLines(final, null, catalog, "manuale").map((l) => l.origin), ["manuale", "listino"]);
  assert.deepEqual(classifyLines(final, null, [], "import").map((l) => l.origin), ["import", "import"]);
  assert.deepEqual(classifyLines(final, null, [], "sconosciuta").map((l) => l.origin), ["sconosciuta", "sconosciuta"]);
  // un prezzo detto nella richiesta si riconosce anche nei preventivi di prima
  assert.deepEqual(classifyLines(final, null, [], "sconosciuta", [35]).map((l) => l.origin), ["dettato", "sconosciuta"]);
  // ma non rende «dettato» un preventivo scritto a mano o importato
  assert.deepEqual(classifyLines(final, null, [], "manuale", [35]).map((l) => l.origin), ["manuale", "manuale"]);
  assert.ok(classifyLines(final, null, [], "sconosciuta").every((l) => l.proposedUnitPrice === null));
});

test("priceCapture — gli importi nella richiesta: solo i numeri con la valuta accanto", () => {
  assert.deepEqual(amountsInRequest("Posa parquet 120 mq a 35 euro al metro, battiscopa 12,50€ al ml, totale circa € 1.200,50. Anno 2026, 3 stanze"), [35, 12.5, 1200.5]);
  assert.deepEqual(amountsInRequest("demolizione a 1.500 euro, trasporto 80 EUR."), [1500, 80]);
  assert.deepEqual(amountsInRequest("rifare il bagno di 6 mq, piastrelle 60x60"), []);
  assert.deepEqual(amountsInRequest(null), []);
});

test("priceCapture — dove si fa il lavoro, e da dove lo si sa", () => {
  const company = { province: "MB", city: "Seregno" };
  // scritto dall'impresa: un capoluogo dice la provincia da solo
  assert.deepEqual(jobPlace({ jobCity: " Bergamo ", quoteProvince: "MB", client: null, company }), { province: "BG", city: "Bergamo", region: "Lombardia", source: "lavoro" });
  // scritto dall'impresa, comune piccolo: vale la sigla messa sul preventivo
  assert.deepEqual(jobPlace({ jobCity: "Carate Brianza", quoteProvince: "MB", client: null, company }), { province: "MB", city: "Carate Brianza", region: "Lombardia", source: "lavoro" });
  // dal cliente
  assert.deepEqual(jobPlace({ jobCity: null, quoteProvince: "MB", client: { nome: "Rossi", indirizzo: "Via Roma 1", city: "Lecco", province: "LC" }, company }), { province: "LC", city: "Lecco", region: "Lombardia", source: "cliente" });
  // dal cliente, con la sigla scritta solo nell'indirizzo
  const dalIndirizzo = jobPlace({ jobCity: null, quoteProvince: "MB", client: { nome: "Rossi", indirizzo: "Via Garibaldi 3, Cantù (CO)" }, company });
  assert.equal(dalIndirizzo.province, "CO");
  assert.equal(dalIndirizzo.source, "cliente");
  // la provincia del preventivo conta solo se è diversa dalla sede
  assert.deepEqual(jobPlace({ jobCity: null, quoteProvince: "VA", client: { nome: "Rossi", indirizzo: "" }, company }), { province: "VA", city: null, region: "Lombardia", source: "preventivo" });
  // altrimenti resta la sede
  assert.deepEqual(jobPlace({ jobCity: null, quoteProvince: "MB", client: { nome: "Rossi", indirizzo: "" }, company }), { province: "MB", city: "Seregno", region: "Lombardia", source: "impresa" });
  // niente di niente
  assert.deepEqual(jobPlace({ jobCity: "", quoteProvince: null, client: null, company: null }), { province: null, city: null, region: null, source: null });
});

test("priceCapture — fascia dell'imponibile", () => {
  assert.equal(sizeBand(0), "fino_1k");
  assert.equal(sizeBand(999.99), "fino_1k");
  assert.equal(sizeBand(1000), "1k_5k");
  assert.equal(sizeBand(4999), "1k_5k");
  assert.equal(sizeBand(5000), "5k_20k");
  assert.equal(sizeBand(20000), "20k_100k");
  assert.equal(sizeBand(100000), "oltre_100k");
});

test("priceCapture — una bozza non dice niente; il resto ha un esito", () => {
  const base = { status: "draft", sentAt: null, pdfDownloadedAt: null, firstViewedAt: null, acceptedAt: null, declinedAt: null, source: "web" };
  const now = new Date();
  assert.equal(quoteOutcome(base), null);
  assert.equal(quoteOutcome({ ...base, status: "pending_payment" }), null);
  assert.equal(quoteOutcome({ ...base, pdfDownloadedAt: now }), "inviato");
  assert.equal(quoteOutcome({ ...base, sentAt: now }), "inviato");
  // sbloccato non vuol dire uscito: con un abbonamento lo è appena si apre
  assert.equal(quoteOutcome({ ...base, status: "unlocked" }), null);
  assert.equal(quoteOutcome({ ...base, status: "unlocked", firstViewedAt: now }), "inviato");
  assert.equal(quoteOutcome({ ...base, source: "import" }), "inviato");
  assert.equal(quoteOutcome({ ...base, sentAt: now, declinedAt: now }), "rifiutato");
  assert.equal(quoteOutcome({ ...base, status: "accepted", declinedAt: now }), "accettato");
});

// ── MOTORE-1 (riga 90): l'originale dice da dove il motore ha preso ogni prezzo ──

test("priceCapture — una proposta lasciata com'era porta la fonte da cui l'ha presa il motore", () => {
  const voce = (descrizione: string, prezzoUnitario: number, extra: Record<string, unknown> = {}) => ({ descrizione, um: "mq", quantita: 10, prezzoUnitario, totale: 10 * prezzoUnitario, ...extra });
  const original = flattenLines([{ lettera: "A", titolo: "Opere", subtotale: 0, voci: [
    voce("Posa gres", 38, { fonte: "dettato" }),
    voce("Tinteggiatura pareti", 9.5, { fonte: "listino" }),
    voce("Demolizione pavimento", 26, { fonte: "storico" }),
    voce("Massetto sabbia e cemento", 19.71, { fonte: "prezzario" }),
    voce("Rasatura armata", 27, { fonte: "ia", daControllare: true }),
    voce("Controsoffitto", 35, { fonte: "stima" }),
    voce("Intonaco civile", 30, { fonte: "prezzario", scalato: true }),
    voce("Battiscopa", 11, { fonte: "prezzario" }),
  ] }]);
  assert.deepEqual(original.map((l) => l.source), ["dettato", "listino", "storico", "prezzario", "ia", "stima", "prezzario", "prezzario"]);
  assert.equal(original[6]?.scaled, true);

  const final = original.map((l) => ({ ...l, unitPrice: l.description === "Battiscopa" ? 14 : l.unitPrice }));
  const origins = classifyLines(final, { kind: "ia", lines: original }, [], "sconosciuta").map((l) => l.origin);
  // Un prezzo piegato per arrivare a un totale non è più quello della fonte; uno cambiato dall'impresa è una correzione.
  assert.deepEqual(origins, ["dettato", "listino", "storico", "prezzario", "ai", "ai", "ai", "ai_corretta"]);
});

test("priceCapture — in un computo dell'impresa le voci prezzate dal motore non sono prezzi del documento", () => {
  const voce = (descrizione: string, prezzoUnitario: number, fonte: string) => ({ descrizione, um: "mq", quantita: 10, prezzoUnitario, totale: 10 * prezzoUnitario, fonte });
  const original = flattenLines([{ lettera: "A", titolo: "Opere", subtotale: 0, voci: [voce("Rasatura pareti", 13.5, "documento"), voce("Tinteggiatura soffitti", 9.5, "storico"), voce("Controsoffitto", 35, "stima"), voce("Zoccolino", 8, "stima")] }]);
  const final = original.map((l) => ({ ...l, unitPrice: l.description === "Zoccolino" ? 10 : l.unitPrice }));
  assert.deepEqual(classifyLines(final, { kind: "documento", lines: original }, [], "sconosciuta").map((l) => l.origin), ["documento", "storico", "ai", "ai_corretta"]);
});
