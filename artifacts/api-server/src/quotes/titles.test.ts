import assert from "node:assert/strict";
import { test } from "vitest";
import { QUOTE_DEFAULT_TITLE, currentQuoteTitle, isGenericQuoteTitle } from "@workspace/config";
import { quotesTable } from "@workspace/db";
import { stripLocationPlaceholder } from "./titles.js";

const TITOLO_DI_IERI = "Analisi Economica e Computo Metrico Prezzato";

// 2026-12-27: il titolare ha tolto il titolo di fabbrica. Un preventivo è un «Preventivo».
test("il titolo di un preventivo nuovo è «Preventivo»; quelli di fabbrica di ieri valgono «Preventivo»", () => {
  assert.equal(QUOTE_DEFAULT_TITLE, "Preventivo");
  assert.equal(currentQuoteTitle(TITOLO_DI_IERI), "Preventivo");
  assert.equal(currentQuoteTitle("  ANALISI ECONOMICA E COMPUTO METRICO PREZZATO "), "Preventivo");
  assert.equal(currentQuoteTitle("Project Quote & Itemized Estimate"), "Preventivo");
  // Quello che scrive l'impresa resta com'è, anche se parla di un computo.
  assert.equal(currentQuoteTitle("Offerta Commerciale"), "Offerta Commerciale");
  assert.equal(currentQuoteTitle("Computo metrico del condominio di via Roma"), "Computo metrico del condominio di via Roma");
  assert.equal(currentQuoteTitle(""), "");
});

test("un titolo generico non distingue un preventivo dall'altro", () => {
  for (const t of [null, undefined, "", "  ", "Preventivo", "PREVENTIVO", TITOLO_DI_IERI]) assert.equal(isGenericQuoteTitle(t), true, String(t));
  for (const t of ["Offerta Commerciale", "Rifacimento tetto", "Preventivo per rifacimento fognatura"]) assert.equal(isGenericQuoteTitle(t), false, t);
});

// I preventivi già salvati non si riscrivono: è la colonna che li legge «Preventivo», per ogni punto dell'app.
test("la colonna del titolo: in lettura e in scrittura il titolo di ieri diventa «Preventivo»", () => {
  const col = quotesTable.titoloPreventivoRiga1;
  assert.equal(col.getSQLType(), "text", "resta una colonna di testo: nessun cambio di tipo nel database");
  assert.equal(col.mapFromDriverValue(TITOLO_DI_IERI), "Preventivo");
  assert.equal(col.mapToDriverValue(TITOLO_DI_IERI), "Preventivo");
  assert.equal(col.mapFromDriverValue("Rifacimento tetto"), "Rifacimento tetto");
  assert.equal(col.mapToDriverValue("Rifacimento tetto"), "Rifacimento tetto");
});

// V2-4: alcuni preventivi v1 avevano "[Comune] ([Prov])" letterale nel titolo
test("stripLocationPlaceholder toglie i segnaposto dell'esempio del prompt", () => {
  assert.equal(stripLocationPlaceholder("Intervento di rifacimento bagno – [Comune] ([Prov])"), "Intervento di rifacimento bagno");
  assert.equal(stripLocationPlaceholder("Intervento di [descrizione breve] - Comune (Prov)"), "Intervento di");
  assert.equal(stripLocationPlaceholder("Intervento di tinteggiatura – Milano (MI)"), "Intervento di tinteggiatura – Milano (MI)");
});
