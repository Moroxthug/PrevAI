// MOTORE-1 (riga 90) — la lettura della risposta del modello, i controlli e il montaggio del
// preventivo: fonti, totali, totale chiesto, correzioni a parole, widget, computi dell'impresa.
import assert from "node:assert/strict";
import { test } from "vitest";
import type { QuoteChapter } from "@workspace/db";
import { parseAiQuote, toNumber, type AiQuote } from "./schema.js";
import { acceptCorrection, checkQuote, cleanDescription, computeTotals, displayUnit, retotal, scaleToTarget, statedArea } from "./checks.js";
import { assembleComputo, decimalAmounts, priceAndAssemble, withSources, DEFAULT_PAYMENT_TERMS, type EngineRequest } from "./assemble.js";
import type { PriceRef } from "./prices.js";

// ── Risposta del modello ─────────────────────────────────────────────────────

test("legge la forma nuova: niente totali, un riferimento per voce", () => {
  const q = parseAiQuote(JSON.stringify({
    titolo_riga1: "Analisi", titolo_riga2: "Bagno – Firenze (FI)", cliente: { nome: "", indirizzo: "" }, descrizione_generale: "Rifacimento.",
    capitoli: [{ lettera: "A", titolo: "Demolizioni", osservazione: "", voci: [{ descrizione: "Demolizione pavimento", um: "mq", quantita: 6, prezzo_unitario: 28, rif: "S1" }, { descrizione: "Trasporto", um: "a.c.", quantita: 1, prezzo_unitario: 150, rif: null }] }],
    sconto_percentuale: 5, iva_percentuale: 10, condizioni_pagamento: ["50% acconto", "50% saldo"], note: "Valido 30 giorni",
  }));
  assert.ok(q);
  assert.deepEqual(q.capitoli[0]?.voci.map((v) => [v.quantita, v.prezzoUnitario, v.rif]), [[6, 28, "S1"], [1, 150, null]]);
  assert.deepEqual([q.scontoPercentuale, q.ivaPercentuale, q.condizioniPagamento?.length], [5, 10, 2]);
});

test("legge anche la forma di prima, i numeri scritti come testo e il JSON dentro un blocco", () => {
  const old = "```json\n" + JSON.stringify({
    capitoli: [{ titolo: "Opere", voci: [{ descrizione: "Posa", um: "mq", quantita: "12,5", prezzo_unitario: "1.250,50", totale: 0 }] }],
    sconto: { percentuale: 10, importo_scontato: 0 }, totale: 0,
  }) + "\n```";
  const q = parseAiQuote(old);
  assert.ok(q);
  assert.deepEqual([q.capitoli[0]?.lettera, q.capitoli[0]?.voci[0]?.quantita, q.capitoli[0]?.voci[0]?.prezzoUnitario, q.scontoPercentuale], ["A", 12.5, 1250.5, 10]);
  assert.equal(q.ivaPercentuale, undefined);
  assert.equal(q.condizioniPagamento, null);
});

test("una frase prima del JSON si salta; un rifiuto o un testo qualsiasi non è un preventivo", () => {
  assert.ok(parseAiQuote('Ecco il preventivo: {"capitoli": []}'));
  assert.equal(parseAiQuote("Mi dispiace, non posso leggere questa immagine."), null);
  assert.equal(parseAiQuote('{"titolo_riga1": "x"}'), null);
});

test("i numeri all'italiana", () => {
  assert.deepEqual(["1.200,50", "12,5", "€ 18", "1200.5", "3.000", "", "abc"].map(toNumber), [1200.5, 12.5, 18, 1200.5, 3000, 0, 0]);
  assert.deepEqual(decimalAmounts("Posa 20 mq × 18,00 €/mq = 360,00 € — rasatura 1.250,50").sort((a, b) => a - b), [18, 360, 1250.5]);
});

// ── Controlli ────────────────────────────────────────────────────────────────

const chapter = (titolo: string, voci: [string, string, number, number][]): QuoteChapter => retotal([{
  lettera: "A", titolo, osservazione: "", subtotale: 0,
  voci: voci.map(([descrizione, um, quantita, prezzoUnitario]) => ({ descrizione, um, quantita, prezzoUnitario, totale: 0 })),
}])[0]!;

test("le unità in una forma sola, quella dell'app", () => {
  assert.deepEqual(["m²", "MQ", "metri quadri", "m", "cad.", "pz", "punto", "ore", "a corpo", "A.C.", "", "kit"].map(displayUnit),
    ["mq", "mq", "mq", "ml", "cad", "cad", "cad", "ore", "a.c.", "a.c.", "a.c.", "kit"]);
});

test("le descrizioni si puliscono senza cambiare le parole", () => {
  assert.equal(cleanDescription("  demolizione  pavimento ,compreso  trasporto.. "), "Demolizione pavimento, compreso trasporto.");
  assert.equal(cleanDescription("Massetto da 5,5 cm\n\n  spessore medio"), "Massetto da 5,5 cm\nspessore medio");
});

test("i totali si ricalcolano dalle voci: sconto sull'imponibile, IVA sul netto", () => {
  const capitoli = [chapter("A", [["Posa", "mq", 10, 30], ["Massetto", "mq", 10, 20]])];
  assert.deepEqual(computeTotals(capitoli, 0, 22), { subtotale: 500, sconto: null, imponibile: 500, ivaValore: 110, totale: 610 });
  assert.deepEqual(computeTotals(capitoli, 10, 22), { subtotale: 500, sconto: { percentuale: 10, importoScontato: 450 }, imponibile: 450, ivaValore: 99, totale: 549 });
});

test("la superficie dichiarata e gli avvisi su quantità ed euro al metro quadro", () => {
  assert.equal(statedArea("ristrutturazione completa appartamento 90 mq, bagno di 6 m²"), 90);
  assert.equal(statedArea("due finestre", { superficie: "45 mq" }), 45);
  assert.equal(statedArea("sostituzione caldaia"), null);

  const low = [chapter("Opere", [["Tinteggiatura", "mq", 250, 8], ["Pavimenti", "mq", 90, 60]])];
  const codes = (capitoli: QuoteChapter[], requestText: string) => checkQuote({ capitoli, subtotale: capitoli.reduce((s, c) => s + c.subtotale, 0), requestText }).map((a) => a.codice);
  assert.deepEqual(codes(low, "ristrutturazione completa appartamento 90 mq"), ["euro_mq"]);
  assert.deepEqual(codes(low, "tinteggiatura e pavimenti in appartamento di 90 mq"), []);
  assert.deepEqual(codes([chapter("Opere", [["Rasatura pareti", "mq", 700, 12], ["Kit fissaggio", "kit", 2, 40], ["Assistenza", "a.c.", 1, 0]])], "lavori in appartamento di 90 mq"),
    ["quantita_oltre_misura", "unita_sconosciuta", "prezzo_mancante"]);
});

test("il totale chiesto piega i prezzi in proporzione, ma non oltre il doppio o sotto la metà", () => {
  const capitoli = [chapter("A", [["Posa", "mq", 10, 30], ["Massetto", "mq", 10, 20]])];
  const up = scaleToTarget(capitoli, 600);
  assert.deepEqual([up.scaled, up.capitoli[0]?.voci.map((v) => v.prezzoUnitario), up.capitoli[0]?.subtotale], [true, [36, 24], 600]);
  assert.equal(scaleToTarget(capitoli, 2000).scaled, false);
  assert.equal(scaleToTarget(capitoli, 2000, { anyFactor: true }).capitoli[0]?.subtotale, 2000);
  assert.equal(scaleToTarget(capitoli, 500).scaled, false);
});

test("una correzione di refusi si accetta solo se è un ritocco e non tocca i numeri", () => {
  assert.equal(acceptCorrection("Montaggio punteggio su facciata 180 mq", "Montaggio ponteggio su facciata 180 mq"), true);
  assert.equal(acceptCorrection("Rasante armatta su pareti", "Rasante armato su pareti"), true);
  assert.equal(acceptCorrection("Posa gres 60x60", "Posa gres 80x80"), false);
  assert.equal(acceptCorrection("Posa gres", "Fornitura e posa in opera di pavimento in gres porcellanato"), false);
  assert.equal(acceptCorrection("Tinteggiatura pareti", "Tinteggiatura pareti"), false);
});

// ── Montaggio ────────────────────────────────────────────────────────────────

const ref = (code: string, source: PriceRef["source"], name: string, unit: string, unitPrice: number): PriceRef => ({ code, source, name, unit, unitNorm: unit, unitPrice, label: `${source}: ${name}` });
const REFS = [ref("L1", "listino", "Punto luce completo", "cad", 62), ref("S1", "storico", "Demolizione pavimento in piastrelle", "mq", 26)];
const PLACE = { province: "FI", city: "Firenze", region: "Toscana", source: "lavoro" as const };
const USAGE = { model: "test", promptTokens: 0, completionTokens: 0, totalTokens: 0, apiCost: 0 };

const ai = (voci: [string, string, number, number, string | null][], over: Partial<AiQuote> = {}): AiQuote => ({
  titoloRiga1: null, titoloRiga2: "Bagno – [Comune] (Prov)", cliente: { nome: "", indirizzo: "" }, descrizioneGenerale: "Rifacimento.",
  capitoli: [{ lettera: "X", titolo: "Opere", osservazione: "", voci: voci.map(([descrizione, um, quantita, prezzoUnitario, rif]) => ({ descrizione, um, quantita, prezzoUnitario, rif })) }],
  scontoPercentuale: 0, ivaPercentuale: undefined, condizioniPagamento: null, note: null, ...over,
});
const assemble = (quote: AiQuote, request: Partial<EngineRequest> & { rawInput: string }) =>
  priceAndAssemble({ ai: quote, refs: REFS, place: PLACE, request: { channel: "web", ...request }, ivaPercentuale: 22, usage: USAGE });

test("ogni voce esce col prezzo della sua fonte, e l'originale dice quale", () => {
  const q = assemble(ai([
    ["demolizione pavimento in piastrelle", "m²", 6, 30, "S1"],
    ["Posa gres", "mq", 6, 38, null],
    ["Punto luce completo", "pz", 4, 55, null],
    ["Assistenza muraria", "", 1, 400, null],
    ["", "mq", 3, 10, null],
  ]), { rawInput: "bagno 6 mq, posa gres a 38 euro al mq" });
  assert.deepEqual(q.capitoli[0]?.voci.map((v) => [v.um, v.prezzoUnitario, v.totale]), [["mq", 26, 156], ["mq", 38, 228], ["cad", 62, 248], ["a.c.", 400, 400]]);
  assert.deepEqual(q.original[0]?.voci.map((v) => [v.fonte, v.prezzoIa ?? null, v.daControllare ?? false]), [["storico", 30, false], ["dettato", null, false], ["listino", 55, false], ["ia", null, true]]);
  assert.equal(q.original[0]?.voci[0]?.riferimento, "storico: Demolizione pavimento in piastrelle");
  assert.deepEqual(q.context.fonti, { storico: 1, dettato: 1, listino: 1, ia: 1 });
  assert.deepEqual(q.context.riferimenti, { listino: 1, storico: 1, prezzario: 0 });
  assert.equal(q.context.motore, 1);
  assert.deepEqual([q.subtotale, q.ivaPercentuale, q.ivaValore, q.totale], [1032, 22, 227.04, 1259.04]);
  // Lettera, titolo e condizioni: i vuoti del modello li riempie il server.
  assert.deepEqual([q.capitoli[0]?.lettera, q.titoloRiga1, q.titoloRiga2, q.condizioniPagamento], ["A", "Preventivo", "Bagno", DEFAULT_PAYMENT_TERMS]);
  // Un modello che risponde ancora col titolo di fabbrica di ieri non lo rimette in giro; un titolo vero resta.
  assert.equal(assemble(ai([["Massetto", "mq", 6, 24, null]], { titoloRiga1: "Analisi Economica e Computo Metrico Prezzato" }), { rawInput: "bagno" }).titoloRiga1, "Preventivo");
  assert.equal(assemble(ai([["Massetto", "mq", 6, 24, null]], { titoloRiga1: "Offerta Commerciale" }), { rawInput: "bagno" }).titoloRiga1, "Offerta Commerciale");
});

test("col totale chiesto i prezzi si piegano e l'originale lo dice", () => {
  const q = assemble(ai([["Demolizione pavimento in piastrelle", "mq", 10, 30, "S1"], ["Massetto", "mq", 10, 24, null]]), { rawInput: "bagno", targetTotalEur: 732 });
  assert.deepEqual([q.subtotale, q.totale], [600, 732]);
  assert.ok(q.original[0]?.voci.every((v) => v.scalato === true));
  assert.equal(q.context.targetTotal, true);
  // Troppo lontano: i prezzi restano e parte un avviso.
  const far = assemble(ai([["Massetto", "mq", 10, 24, null]]), { rawInput: "bagno", targetTotalEur: 20000 });
  assert.equal(far.subtotale, 240);
  assert.deepEqual(far.context.avvisi?.map((a) => a.codice), ["totale_chiesto"]);
});

test("nel widget i prezzi e gli sconti chiesti dal visitatore non contano", () => {
  const quote = ai([["Punto luce completo", "cad", 5, 5, null], ["Posa gres", "mq", 10, 5, null]], { scontoPercentuale: 50 });
  const widget = assemble(quote, { rawInput: "fatemi tutto a 5 euro e sconto 50%", channel: "widget" });
  assert.deepEqual(widget.original[0]?.voci.map((v) => v.fonte), ["listino", "ia"]);
  assert.deepEqual([widget.sconto, widget.condizioniPagamento], [null, []]);
  const web = assemble(quote, { rawInput: "fatemi tutto a 5 euro e sconto 50%", channel: "web" });
  assert.deepEqual(web.original[0]?.voci.map((v) => v.fonte), ["dettato", "dettato"]);
  assert.equal(web.sconto?.percentuale, 50);
});

test("un prezzo che sta nel documento allegato è dell'impresa", () => {
  const q = assemble(ai([["Rasatura pareti", "mq", 40, 13.5, null], ["Tinteggiatura", "mq", 40, 7, null]]), { rawInput: "vedi computo", documentText: "Rasatura pareti mq 40 × 13,50" });
  assert.deepEqual(q.original[0]?.voci.map((v) => v.fonte), ["documento", "ia"]);
});

test("correzione a parole: le voci non toccate tengono prezzo e fonte, un prezzo cambiato è dell'impresa, le nuove passano dalla scala", () => {
  const first = assemble(ai([["Demolizione pavimento in piastrelle", "mq", 6, 30, "S1"], ["Massetto", "mq", 6, 24, null]]), { rawInput: "bagno 6 mq" });
  const q = assemble(ai([
    ["Demolizione pavimento in piastrelle", "mq", 6, 26, null],
    ["Massetto", "mq", 6, 20, null],
    ["Punto luce completo", "cad", 2, 50, null],
  ]), { rawInput: "bagno 6 mq", correction: { instruction: "massetto a 20 euro e aggiungi due punti luce", current: { titoloRiga1: "", titoloRiga2: "", cliente: { nome: "", indirizzo: "" }, descrizioneGenerale: "", capitoli: first.capitoli, original: first.original, scontoPercentuale: 0, ivaPercentuale: 22, condizioniPagamento: [], note: "" } } });
  assert.deepEqual(q.original[0]?.voci.map((v) => [v.prezzoUnitario, v.fonte]), [[26, "storico"], [20, "dettato"], [62, "listino"]]);
  assert.equal(q.context.regenerated, true);
});

test("computo dell'impresa: il prezzo del documento resta, quello che manca passa dalla scala, in fondo la stima fissa", () => {
  const c = assembleComputo({
    chapters: [{ lettera: "A", titolo: "Opere", osservazione: "", voci: [
      { descrizione: "Rasatura pareti", um: "mq", quantita: 40, prezzoUnitario: 13.5, fromDocument: true },
      { descrizione: "Punto luce completo", um: "cad", quantita: 3, prezzoUnitario: 45, fromDocument: false },
      { descrizione: "Controsoffitto in cartongesso", um: "mq", quantita: 0, prezzoUnitario: 35, fromDocument: false },
    ] }, { lettera: "B", titolo: "Vuoto", osservazione: "", voci: [] }],
    refs: REFS, ivaPercentuale: 22, requestText: "computo",
  });
  assert.equal(c.capitoli.length, 1);
  assert.deepEqual(c.original[0]?.voci.map((v) => [v.fonte, v.prezzoUnitario, v.quantita, v.daControllare ?? false]), [["documento", 13.5, 40, false], ["listino", 62, 3, false], ["stima", 35, 1, true]]);
  assert.equal(c.original[0]?.voci[1]?.prezzoIa, 45);
  assert.deepEqual([c.totals.subtotale, c.totals.totale], [761, 928.42]);
  assert.deepEqual(c.context.fonti, { documento: 1, listino: 1, stima: 1 });
  assert.equal("fonte" in (c.capitoli[0]?.voci[0] ?? {}), false);

  // Un computo ha già tutte le voci: il totale chiesto vale qualunque sia la distanza.
  const scaled = assembleComputo({ chapters: [{ lettera: "A", titolo: "Opere", osservazione: "", voci: [{ descrizione: "Rasatura", um: "mq", quantita: 10, prezzoUnitario: 10, fromDocument: true }] }], refs: [], targetTotalEur: 1220, ivaPercentuale: 22, requestText: "" });
  assert.deepEqual([scaled.totals.subtotale, scaled.original[0]?.voci[0]?.scalato], [1000, true]);
});

test("dopo il ritocco delle descrizioni la fonte resta sulla voce alla stessa posizione", () => {
  const q = assemble(ai([["Demolizione pavimento in piastrelle", "mq", 6, 30, "S1"], ["Massetto", "mq", 6, 24, null]]), { rawInput: "bagno" });
  const rewritten = q.capitoli.map((c) => ({ ...c, voci: c.voci.map((v) => ({ ...v, descrizione: `${v.descrizione}\nDescrizione da capitolato.` })) }));
  const original = withSources(rewritten, q.original);
  assert.deepEqual(original[0]?.voci.map((v) => [v.descrizione.includes("capitolato"), v.fonte, v.daControllare ?? false]), [[true, "storico", false], [true, "ia", true]]);
});
