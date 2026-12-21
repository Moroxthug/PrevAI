// MOTORE-1 (riga 90) — la scala dei prezzi: quale fonte prezza una voce, e quando un riferimento
// citato dal modello va scartato.
import assert from "node:assert/strict";
import { test } from "vitest";
import { catalogRefs, documentRefs, historyRefs, prezzarioRefs, refsPrompt, resolveLinePrice, zoneRefs, type HistoryRow, type PriceRef } from "./prices.js";

const ref = (code: string, source: PriceRef["source"], name: string, unit: string, unitPrice: number, note?: string): PriceRef => ({
  code, source, name, unit, unitNorm: unit === "m²" ? "mq" : unit, unitPrice, label: `${source}: ${name}`, ...(note ? { note } : null),
});

const REFS: PriceRef[] = [
  ref("L1", "listino", "Tinteggiatura pareti e soffitti a due mani", "mq", 9.5),
  ref("L2", "listino", "Posa pavimento in gres porcellanato", "mq", 34, "sola posa, materiale escluso"),
  ref("L3", "listino", "Punto luce completo", "cad", 62),
  ref("S1", "storico", "Demolizione di pavimento in piastrelle compreso sottofondo", "mq", 26),
  ref("S2", "storico", "Montaggio e smontaggio ponteggio", "mq", 12.5),
  ref("P1", "prezzario", "Demolizione di rivestimento in piastrelle", "m²", 12.92),
  ref("P2", "prezzario", "Intonaco civile su soffitti", "m²", 31.87),
  ref("P3", "prezzario", "Tinteggiatura interna con idropittura lavabile", "m²", 8.16),
];

const price = (description: string, unit: string, aiPrice: number, cited: string | null, dictated: number[] = []) =>
  resolveLinePrice({ description, unit, aiPrice, cited }, REFS, dictated);

test("un prezzo detto nella richiesta vince su tutto, listino compreso", () => {
  const r = price("Posa pavimento in gres porcellanato (solo posa, materiale escluso)", "mq", 38, "L2", [38]);
  assert.deepEqual([r.source, r.unitPrice, r.check], ["dettato", 38, false]);
});

test("la riga citata dal modello dà il prezzo: il numero viene dalla fonte, non dal modello", () => {
  const r = price("Punto luce completo a vista in tubo rigido IP55", "cad", 55, "L3");
  assert.deepEqual([r.source, r.unitPrice, r.aiPrice, r.check], ["listino", 62, 55, false]);
  assert.equal(r.ref?.code, "L3");
});

test("senza citazione vale lo stesso nome con la stessa unità", () => {
  const r = price("Montaggio e smontaggio ponteggio per l'accesso alla facciata", "mq", 2.5, null);
  assert.deepEqual([r.source, r.unitPrice], ["storico", 12.5]);
});

test("nessuna fonte: resta la stima del modello, da controllare", () => {
  const r = price("Sostituzione caldaia a condensazione 24 kW", "cad", 1700, null);
  assert.deepEqual([r.source, r.unitPrice, r.check, r.ref], ["ia", 1700, true, null]);
});

test("una citazione con un'altra unità di misura non vale", () => {
  const r = price("Tinteggiatura pareti a due mani", "a.c.", 600, "L1");
  assert.equal(r.source, "ia");
  assert.deepEqual(r.rejected, { code: "L1", reason: "unita" });
});

test("demolire non è posare, anche se il resto del nome è uguale", () => {
  const r = price("Demolizione pavimento in gres porcellanato", "mq", 22, "L2");
  assert.equal(r.source, "ia");
  assert.equal(r.rejected?.reason, "lavoro");
});

test("la sola posa non prezza una fornitura e posa", () => {
  const r = price("Fornitura e posa di pavimento in gres porcellanato", "mq", 60, "L2");
  assert.equal(r.source, "ia");
  assert.equal(r.rejected?.reason, "fornitura");
});

test("un intonaco non prezza una tinteggiatura: la citazione sbagliata cade e vale il nome giusto", () => {
  const r = price("Tinteggiatura interna su soffitti con idropittura lavabile", "mq", 8, "P2");
  assert.equal(r.rejected?.reason, "nome");
  assert.deepEqual([r.source, r.unitPrice], ["prezzario", 8.16]);
});

test("un riferimento lontanissimo dalla stima del modello è un abbinamento sbagliato", () => {
  const r = resolveLinePrice({ description: "Punto luce completo", unit: "cad", aiPrice: 60, cited: "X1" }, [ref("X1", "prezzario", "Punto luce completo", "cad", 900)], []);
  assert.equal(r.source, "ia");
  assert.equal(r.rejected?.reason, "grandezza");
});

test("listino e storico con lo stesso nome valgono anche lontano dalla stima: sono prezzi dell'impresa", () => {
  assert.deepEqual([price("Montaggio e smontaggio ponteggio per l'accesso alla facciata", "mq", 2.5, null).source, price("Montaggio e smontaggio ponteggio", "mq", 2.5, null).unitPrice], ["storico", 12.5]);
  const r = resolveLinePrice({ description: "Punto luce completo", unit: "cad", aiPrice: 10, cited: null }, [ref("L1", "listino", "Punto luce completo", "cad", 62)], []);
  assert.deepEqual([r.source, r.unitPrice], ["listino", 62]);
});

test("una citazione solo somigliante perde contro il nome giusto, anche se più in basso nella scala", () => {
  // Il modello cita la demolizione del PAVIMENTO (storico) per quella del RIVESTIMENTO: c'è la voce giusta nel prezzario.
  const r = price("Demolizione rivestimento in piastrelle delle pareti, compreso carico e trasporto a discarica", "mq", 25, "S1");
  assert.deepEqual([r.source, r.unitPrice, r.check], ["prezzario", 12.92, false]);
});

test("una citazione solo somigliante, senza di meglio, dà il prezzo ma resta da controllare", () => {
  const r = price("Tinteggiatura facciata a due mani con vernice al quarzo", "mq", 9.2, "L1");
  assert.deepEqual([r.source, r.unitPrice, r.check], ["listino", 9.5, true]);
});

test("a parità di voce vale la fonte più in alto nella scala", () => {
  const refs = [ref("P1", "prezzario", "Rasatura di pareti", "m²", 10.26), ref("S1", "storico", "Rasatura di pareti", "mq", 14), ref("L1", "listino", "Rasatura di pareti", "mq", 16)];
  assert.equal(resolveLinePrice({ description: "Rasatura di pareti", unit: "mq", aiPrice: 12, cited: "P1" }, refs, []).source, "listino");
  assert.equal(resolveLinePrice({ description: "Rasatura di pareti", unit: "mq", aiPrice: 12, cited: null }, refs.slice(0, 2), []).source, "storico");
});

test("un codice che non esiste non prezza niente", () => {
  const r = price("Assistenza muraria agli impianti", "a.c.", 400, "Z9");
  assert.equal(r.source, "ia");
  assert.deepEqual(r.rejected, { code: "Z9", reason: "codice" });
});

// ── Fonti ────────────────────────────────────────────────────────────────────

const row = (description: string, unit: string, unitPrice: number, origin: HistoryRow["origin"], outcome: HistoryRow["outcome"] = "inviato"): HistoryRow => ({ description, unit, unitPrice, origin, outcome });

test("storico: un prezzo scritto dall'impresa basta una volta", () => {
  const refs = historyRefs([row("Rasatura pareti a gesso", "mq", 14, "manuale")], { includeImported: false });
  assert.deepEqual(refs.map((r) => [r.code, r.source, r.unitPrice, r.unitNorm]), [["S1", "storico", 14, "mq"]]);
});

test("storico: i preventivi di prima di DATI-1 servono in due, e vale la mediana", () => {
  assert.equal(historyRefs([row("Ponteggio", "mq", 12, "sconosciuta")], { includeImported: false }).length, 0);
  const refs = historyRefs([row("Ponteggio", "mq", 12, "sconosciuta"), row("Ponteggio", "mq", 13, "sconosciuta")], { includeImported: false });
  assert.equal(refs[0]?.unitPrice, 12.5);
});

test("storico: una stima dell'IA lasciata com'era non torna indietro, salvo che il cliente l'abbia accettata", () => {
  assert.equal(historyRefs([row("Massetto", "mq", 24, "ai"), row("Massetto", "mq", 24, "ai")], { includeImported: false }).length, 0);
  assert.equal(historyRefs([row("Massetto", "mq", 24, "prezzario")], { includeImported: false }).length, 0);
  assert.equal(historyRefs([row("Massetto", "mq", 24, "ai", "accettato"), row("Massetto", "mq", 26, "ai", "accettato")], { includeImported: false })[0]?.unitPrice, 25);
});

test("storico: le voci a corpo non hanno un prezzo unitario da riusare", () => {
  assert.equal(historyRefs([row("Allestimento cantiere", "a corpo", 500, "manuale"), row("Trasporti", "a.c.", 300, "manuale")], { includeImported: false }).length, 0);
});

test("storico: i vecchi preventivi importati contano solo col piano che li comprende", () => {
  const rows = [row("Tinteggiatura", "mq", 9, "import")];
  assert.equal(historyRefs(rows, { includeImported: false }).length, 0);
  assert.equal(historyRefs(rows, { includeImported: true }).length, 1);
});

test("storico: la mediana guarda solo le cinque righe più recenti, e i prezzi dell'impresa vincono sugli altri", () => {
  const recent = [10, 10, 10, 10, 10, 99, 99, 99].map((p) => row("Battiscopa in gres", "ml", p, "ai_corretta"));
  assert.equal(historyRefs(recent, { includeImported: false })[0]?.unitPrice, 10);
  const mixed = [row("Zoccolino", "ml", 8, "sconosciuta"), row("Zoccolino", "ml", 8, "sconosciuta"), row("Zoccolino", "ml", 11, "dettato")];
  assert.equal(historyRefs(mixed, { includeImported: false })[0]?.unitPrice, 11);
});

test("listino: una riga per voce col prezzo, codici L1, L2…", () => {
  const refs = catalogRefs([{ nome: "Tinteggiatura", um: "mq", prezzoUnitario: "9.50", note: "due mani" }, { nome: "Senza prezzo", um: "mq", prezzoUnitario: "0" }, { nome: "Punto luce", um: "cad", prezzoUnitario: 62 }]);
  assert.deepEqual(refs.map((r) => [r.code, r.name, r.unitPrice]), [["L1", "Tinteggiatura", 9.5], ["L2", "Punto luce", 62]]);
  assert.equal(refs[0]?.note, "due mani");
});

test("listino lungo: restano le voci più vicine alla richiesta", () => {
  const many = Array.from({ length: 120 }, (_, i) => ({ nome: `Voce generica ${i}`, um: "cad", prezzoUnitario: 10 }));
  const refs = catalogRefs([...many, { nome: "Posa parquet prefinito", um: "mq", prezzoUnitario: 28 }], "posa parquet in soggiorno");
  assert.equal(refs.length, 80);
  assert.equal(refs[0]?.name, "Posa parquet prefinito");
});

test("documenti dell'impresa: proseguono la numerazione dello storico", () => {
  const refs = documentRefs([{ workType: "Cartongesso", unitPrice: "32", unit: "mq" }, { workType: "cartongesso", unitPrice: "36", unit: "mq" }, { workType: "Sopralluogo", unitPrice: "80", unit: "a corpo" }], 4);
  assert.deepEqual(refs.map((r) => [r.code, r.unitPrice]), [["S5", 34]]);
});

test("i prezzi di zona sono spenti finché non si decide D30", () => {
  assert.deepEqual(zoneRefs(), []);
});

test("prezzario: solo nelle regioni importate, col prezzo della provincia dove c'è", () => {
  assert.deepEqual(prezzarioRefs({ province: "MI", region: "Lombardia" }), []);
  assert.deepEqual(prezzarioRefs({ province: null, region: null }), []);
  const firenze = prezzarioRefs({ province: "FI", region: "Toscana" });
  const bari = prezzarioRefs({ province: "BA", region: "Puglia" });
  assert.ok(firenze.length > 100 && bari.length > 100);
  const demolizione = firenze.find((r) => r.name === "Demolizione di rivestimento in piastrelle");
  assert.deepEqual([demolizione?.unitPrice, demolizione?.unitNorm, demolizione?.source], [12.92, "mq", "prezzario"]);
  assert.match(demolizione?.label ?? "", /^Prezzario Toscana 2027: /);
  // Senza la provincia vale il punto di mezzo fra minimo e massimo della regione.
  const toscana = prezzarioRefs({ province: null, region: "Toscana" }).find((r) => r.name === "Demolizione di rivestimento in piastrelle");
  assert.equal(toscana?.unitPrice, 12.71);
  assert.ok(bari.every((r) => /^P\d+$/.test(r.code) && r.unitPrice > 0));
});

test("il modello vede codici, nomi e unità, mai i prezzi", () => {
  const text = refsPrompt(REFS);
  assert.match(text, /L3 \| Punto luce completo \| cad/);
  assert.match(text, /L2 \| Posa pavimento in gres porcellanato \(sola posa, materiale escluso\) \| mq/);
  assert.doesNotMatch(text, /62|12[.,]92|9[.,]5/);
  assert.ok(text.indexOf("LISTINO") < text.indexOf("PREZZARIO"));
  assert.equal(refsPrompt([]), "");
});
