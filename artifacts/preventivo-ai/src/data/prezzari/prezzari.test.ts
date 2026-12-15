// PREZZARIO-1: nessun prezzo senza fonte.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LAVORAZIONI } from "./corrispondenze.ts";
import { FONTI_PREZZARI } from "./fonti.ts";
import type { ValoriImportati } from "./tipi.ts";
import { problemiPrezzari } from "./verifica.ts";
import { PAGINE_PREZZI } from "./pagine.ts";
import { htmlIncorpora } from "../../../scripts/prezzi-incorpora.ts";
import { codiceIncorpora, lavorazioniDi } from "../../lib/prezzi-ufficiali.ts";

const valori: ValoriImportati = JSON.parse(readFileSync(new URL("./valori.json", import.meta.url), "utf8"));
const controlla = (cambia: (dati: { fonti: typeof FONTI_PREZZARI; lavorazioni: typeof LAVORAZIONI; valori: ValoriImportati }) => void) => {
  const dati = structuredClone({ fonti: FONTI_PREZZARI, lavorazioni: LAVORAZIONI, valori });
  cambia(dati);
  return problemiPrezzari(dati.fonti, dati.lavorazioni, dati.valori).join("\n");
};

test("i dati pubblicati hanno tutti una fonte completa", () => {
  assert.equal(controlla(() => {}), "");
});

test("si ferma se manca atto, licenza aperta o file di origine", () => {
  assert.match(controlla((d) => { d.fonti.puglia.atto = ""; }), /puglia: fonte senza atto/);
  assert.match(controlla((d) => { d.fonti.puglia.licenza = "CC BY-NC 4.0"; }), /non permette il riuso/);
  assert.match(controlla((d) => { d.valori.file.toscana = []; }), /toscana: file ufficiale/);
});

test("si ferma se un valore perde codice, testo, prezzo o unità", () => {
  assert.match(controlla((d) => { d.valori.voci[0].articolo = ""; }), /testo ufficiale/);
  assert.match(controlla((d) => { d.valori.voci[0].min = 0; }), /prezzo non valido/);
  assert.match(controlla((d) => { d.valori.voci[0].um = "cad"; }), /è in cad/);
  assert.match(controlla((d) => { d.valori.voci.shift(); }), /non è tra i valori importati/);
});

test("si ferma se una lavorazione cita un codice inesistente", () => {
  assert.match(controlla((d) => { d.lavorazioni[0].regioni.puglia = { codici: ["99.X99.999.999"] }; }), /99\.X99\.999\.999 non è tra i valori/);
});

test("un prezzo senza utile d'impresa va dichiarato nella nota", () => {
  assert.match(controlla((d) => { delete d.lavorazioni.find((l) => l.id === "ponteggio-nolo")!.nota; }), /senza utile/);
});

test("la forbice toscana viene da tutte e 10 le province", () => {
  for (const v of valori.voci.filter((x) => x.regione === "toscana")) {
    const prezzi = Object.values(v.province ?? {});
    assert.equal(prezzi.length, 10, v.codice);
    assert.equal(v.min, Math.min(...prezzi), v.codice);
    assert.equal(v.max, Math.max(...prezzi), v.codice);
  }
});

test("ogni tabella da incorporare ha tutti i lavori, la fonte e il link, senza script né indicizzazione", () => {
  for (const p of PAGINE_PREZZI) {
    const html = htmlIncorpora(p), codice = codiceIncorpora(p);
    assert.equal(html.match(/<th scope="row">/g)?.length, lavorazioniDi(p).length, p.slug);
    assert.doesNotMatch(html, /<script|undefined|NaN|Infinity/, p.slug);
    assert.match(html, /name="robots" content="noindex,follow"/);
    for (const f of Object.values(FONTI_PREZZARI)) assert.ok(html.includes(f.url), p.slug);
    assert.ok(html.includes(`href="https://prevai.it/prezzi/${p.slug}/"`), p.slug);
    assert.ok(codice.includes(`src="https://prevai.it/incorpora/prezzi/${p.slug}/"`) && codice.includes(`<a href="https://prevai.it/prezzi/${p.slug}/">`), p.slug);
  }
});
