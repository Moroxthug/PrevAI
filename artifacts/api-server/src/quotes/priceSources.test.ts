// MOTORE-2 (riga 92) — la parte pura: per ogni voce di adesso, da dove viene il suo prezzo, e gli
// avvisi ricalcolati sulle voci di adesso.
import assert from "node:assert/strict";
import { test } from "vitest";
import type { AiOriginalChapter, AiOriginalLine, QuoteChapter } from "@workspace/db";
import { quotePriceSources } from "./priceSources.js";

type Voce = [descrizione: string, um: string, quantita: number, prezzo: number, meta?: Partial<AiOriginalLine>];

const round2 = (n: number) => Math.round(n * 100) / 100;
const proposta = (voci: Voce[]): AiOriginalChapter[] => [{
  lettera: "A", titolo: "Opere", subtotale: round2(voci.reduce((s, v) => s + v[2] * v[3], 0)),
  voci: voci.map(([descrizione, um, quantita, prezzoUnitario, meta]) => ({ descrizione, um, quantita, prezzoUnitario, totale: round2(quantita * prezzoUnitario), ...meta })),
}];
/** Il preventivo com'è nel database: le stesse voci senza niente della fonte. */
const preventivo = (original: AiOriginalChapter[]): QuoteChapter[] =>
  original.map((c) => ({ lettera: c.lettera, titolo: c.titolo, subtotale: c.subtotale, voci: c.voci.map(({ descrizione, um, quantita, prezzoUnitario, totale }) => ({ descrizione, um, quantita, prezzoUnitario, totale })) }));
const subtotale = (capitoli: QuoteChapter[]) => round2(capitoli.reduce((s, c) => s + c.voci.reduce((t, v) => t + v.quantita * v.prezzoUnitario, 0), 0));
const fonti = (capitoli: QuoteChapter[], original: AiOriginalChapter[] | null, requestText = "", context: { avvisi?: { codice: string; testo: string }[] } | null = null) =>
  quotePriceSources({ capitoli, subtotale: subtotale(capitoli), requestText, original: original ? { capitoli: original, context } : null });

const BAGNO = proposta([
  ["Rimozione di piastrelle esistenti a pavimento", "mq", 20, 18, { fonte: "storico", riferimento: "I tuoi preventivi: Rimozione piastrelle esistenti (3 volte)", prezzoIa: 25 }],
  ["Posa di piastrelle in gres porcellanato 60x60", "mq", 20, 38, { fonte: "dettato", riferimento: "Detto nella richiesta" }],
  ["Punto luce completo", "cad", 4, 62, { fonte: "listino", riferimento: "Listino: Punto luce completo", prezzoIa: 55 }],
  ["Intonaco civile su soffitti", "mq", 6, 12.92, { fonte: "prezzario", riferimento: "Prezzario Toscana 2027: Intonaco civile su soffitti" }],
  ["Rasatura a gesso delle pareti", "mq", 30, 14, { fonte: "prezzario", riferimento: "Prezzario Toscana 2027: Rasatura armata", daControllare: true }],
  ["Assistenza muraria agli impianti", "a.c.", 1, 400, { fonte: "ia", daControllare: true }],
]);

test("priceSources — senza una proposta del motore non c'è niente da dire", () => {
  const capitoli = preventivo(BAGNO);
  assert.equal(fonti(capitoli, null).available, false);
  // una proposta di prima di MOTORE-1: le voci ci sono, la fonte no
  const vecchia = proposta([["Punto luce completo", "cad", 4, 62]]);
  assert.deepEqual(fonti(preventivo(vecchia), vecchia), { available: false, lines: [], counts: {}, toCheck: 0, warnings: [] });
});

test("priceSources — una voce lasciata com'era dice la fonte da cui il motore ha preso il prezzo", () => {
  const r = fonti(preventivo(BAGNO), BAGNO);
  assert.equal(r.available, true);
  assert.deepEqual(r.lines.map((l) => [l.ci, l.vi, l.kind, l.label, l.check]), [
    [0, 0, "storico", "I tuoi preventivi: Rimozione piastrelle esistenti (3 volte)", false],
    [0, 1, "dettato", "Detto nella richiesta", false],
    [0, 2, "listino", "Listino: Punto luce completo", false],
    [0, 3, "prezzario", "Prezzario Toscana 2027: Intonaco civile su soffitti", false],
    [0, 4, "prezzario", "Prezzario Toscana 2027: Rasatura armata", true], // voce solo simile
    [0, 5, "ia", null, true],
  ]);
  assert.deepEqual(r.counts, { storico: 1, dettato: 1, listino: 1, prezzario: 2, ia: 1 });
  assert.equal(r.toCheck, 2);
  assert.ok(r.lines.every((l) => l.proposedUnitPrice === null));
  // la stima del modello accanto a un prezzo dell'impresa non esce: all'editor non serve
  assert.ok(!JSON.stringify(r).includes("prezzoIa"));
});

test("priceSources — un prezzo cambiato è dell'impresa, e si vede la proposta di prima", () => {
  const capitoli = preventivo(BAGNO);
  capitoli[0]!.voci[2]!.prezzoUnitario = 70; // il punto luce dal listino
  capitoli[0]!.voci[5]!.prezzoUnitario = 350; // la stima
  const r = fonti(capitoli, BAGNO);
  assert.deepEqual(r.lines.map((l) => [l.kind, l.proposedUnitPrice, l.check]).filter((_, i) => i === 2 || i === 5), [["modificato", 62, false], ["modificato", 400, false]]);
  assert.equal(r.toCheck, 1); // resta solo la voce simile del prezzario
  assert.deepEqual(r.counts, { storico: 1, dettato: 1, prezzario: 2, modificato: 2 });
  // rimesso il prezzo proposto, torna la fonte
  capitoli[0]!.voci[2]!.prezzoUnitario = 62;
  assert.equal(fonti(capitoli, BAGNO).lines[2]!.kind, "listino");
});

test("priceSources — voci aggiunte, tolte e rinominate: ognuna tiene la sua", () => {
  const capitoli = preventivo(BAGNO);
  capitoli[0]!.voci.splice(0, 1); // via la rimozione: le altre salgono di un posto
  capitoli[0]!.voci[0]!.descrizione = "Posa gres 60x60 a colla"; // rinominata: stessa unità e stesso prezzo
  capitoli[0]!.voci.push({ descrizione: "Sgombero e pulizia finale", um: "a.c.", quantita: 1, prezzoUnitario: 180, totale: 180 });
  capitoli.push({ lettera: "B", titolo: "Extra", subtotale: 90, voci: [{ descrizione: "Sostituzione sifone", um: "cad", quantita: 1, prezzoUnitario: 90, totale: 90 }] });
  const r = fonti(capitoli, BAGNO);
  assert.deepEqual(r.lines.map((l) => [l.ci, l.vi, l.kind]), [
    [0, 0, "dettato"], [0, 1, "listino"], [0, 2, "prezzario"], [0, 3, "prezzario"], [0, 4, "ia"], [0, 5, "manuale"], [1, 0, "manuale"],
  ]);
  assert.equal(r.counts.manuale, 2);
});

test("priceSources — stima fissa di un computo, documento dell'impresa e totale chiesto", () => {
  const computo = proposta([
    ["Tinteggiatura pareti", "mq", 80, 9, { fonte: "documento" }],
    ["Battiscopa in legno", "ml", 30, 12, { fonte: "stima", daControllare: true }],
  ]);
  assert.deepEqual(fonti(preventivo(computo), computo).lines.map((l) => [l.kind, l.check]), [["documento", false], ["ia", true]]);

  // col totale chiesto i prezzi sono piegati: non sono più quelli del listino né una stima da controllare
  const piegato = proposta([
    ["Punto luce completo", "cad", 4, 58.9, { fonte: "listino", riferimento: "Listino: Punto luce completo", scalato: true }],
    ["Assistenza muraria agli impianti", "a.c.", 1, 380, { fonte: "ia", daControllare: true, scalato: true }],
  ]);
  const r = fonti(preventivo(piegato), piegato);
  assert.deepEqual(r.lines.map((l) => [l.kind, l.label, l.check]), [["totale", null, false], ["totale", null, false]]);
  assert.equal(r.toCheck, 0);
});

test("priceSources — gli avvisi si ricalcolano sulle voci di adesso", () => {
  const richiesta = "Ristrutturazione completa di un appartamento di 60 mq";
  const lavoro = proposta([
    ["Rasatura pareti", "mq", 900, 14, { fonte: "ia", daControllare: true }], // 900 mq su una casa di 60
    ["Fornitura sanitari", "pz", 3, 250, { fonte: "ia", daControllare: true }], // «pz» non è un'unità dell'app
    ["Sopralluogo", "a.c.", 1, 0, { fonte: "ia", daControllare: true }],
  ]);
  const capitoli = preventivo(lavoro);
  const r = fonti(capitoli, lavoro, richiesta);
  assert.deepEqual(r.warnings.map((w) => [w.code, w.ci, w.vi]), [["quantita_oltre_misura", 0, 0], ["prezzo_mancante", 0, 2], ["euro_mq", null, null]]);
  assert.match(r.warnings[0]!.text, /900 mq su un lavoro di 60 mq/);
  // una voce senza prezzo non ha una fonte: la dice l'avviso
  assert.deepEqual(r.lines.map((l) => l.vi), [0, 1]);

  // corretta la quantità e messo il prezzo, gli avvisi se ne vanno da soli; resta l'euro al metro quadro (troppo basso)
  capitoli[0]!.voci[0]!.quantita = 150;
  capitoli[0]!.voci[2]!.prezzoUnitario = 80;
  assert.deepEqual(fonti(capitoli, lavoro, richiesta).warnings.map((w) => w.code), ["euro_mq"]);
});

test("priceSources — «il totale chiesto era…» vale finché l'imponibile è quello della proposta", () => {
  const avvisi = [{ codice: "totale_chiesto", testo: "Il totale chiesto era 12.000 €: con queste voci si arriva a 3.000 €. Mancano voci o misure." }, { codice: "unita_sconosciuta", testo: "non deve uscire" }];
  const lavoro = proposta([["Punto luce completo", "cad", 4, 62, { fonte: "listino", riferimento: "Listino: Punto luce completo" }]]);
  const capitoli = preventivo(lavoro);
  assert.deepEqual(fonti(capitoli, lavoro, "", { avvisi }).warnings.map((w) => w.code), ["totale_chiesto"]);
  capitoli[0]!.voci[0]!.quantita = 6;
  assert.deepEqual(fonti(capitoli, lavoro, "", { avvisi }).warnings, []);
});

test("priceSources — un preventivo vecchio con voci a metà non rompe niente", () => {
  const lavoro = proposta([["Punto luce completo", "cad", 4, 62, { fonte: "listino", riferimento: "Listino: Punto luce completo" }]]);
  const rotto = [{ lettera: "A", titolo: "Opere", voci: [{ um: "cad", quantita: "4", prezzoUnitario: "62" }, null] }, null, { titolo: "Vuoto" }] as unknown as QuoteChapter[];
  const r = quotePriceSources({ capitoli: rotto, subtotale: 248, requestText: "", original: { capitoli: lavoro, context: null } });
  assert.equal(r.available, true);
  assert.deepEqual(r.lines.map((l) => [l.ci, l.vi, l.kind]), [[0, 0, "listino"]]); // stessa unità e stesso prezzo: è la voce di prima
});
