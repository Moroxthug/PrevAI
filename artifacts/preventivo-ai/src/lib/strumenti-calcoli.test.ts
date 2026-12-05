// STRUMENTI-1: i calcolatori devono dare le stesse cifre degli esempi delle guide del blog.
import test from "node:test";
import assert from "node:assert/strict";
import { calcolaIva, calcolaMassetto, calcolaPiastrelle, calcolaPittura, calcolaRicarico, fmt, num } from "./strumenti-calcoli.ts";

test("num accetta la virgola e scarta vuoti e negativi", () => {
  assert.equal(num("2,70"), 2.7);
  assert.equal(num(""), 0);
  assert.equal(num("-3"), 0);
  assert.equal(num("abc"), 0);
});

test("pittura: camera 4×3,5×2,7 della guida (51,14 mq con tutte le aperture, 54,50 vuoto per pieno)", () => {
  const base = {
    stanze: [{ lunghezza: 4, larghezza: 3.5, altezza: 2.7 }],
    soffitto: true,
    aperture: [
      { larghezza: 0.8, altezza: 2.1, quantita: 1 },
      { larghezza: 1.2, altezza: 1.4, quantita: 1 },
    ],
    mani: 2,
    resa: 10,
    secchio: 14,
    scorta: 0,
    prezzoMq: 0,
  };
  assert.equal(calcolaPittura({ ...base, regola: "tutte" }).mq, 51.14);
  assert.equal(calcolaPittura({ ...base, regola: "oltre4" }).mq, 54.5);
  assert.equal(calcolaPittura({ ...base, regola: "nessuna" }).mq, 54.5);
});

test("pittura: 300 mq a due mani con resa 10 = 60 litri, 5 secchi da 14 con il 15% di scorta", () => {
  const r = calcolaPittura({
    stanze: [{ lunghezza: 150, larghezza: 0, altezza: 1 }],
    soffitto: false,
    aperture: [],
    regola: "tutte",
    mani: 2,
    resa: 10,
    secchio: 14,
    scorta: 15,
    prezzoMq: 8,
  });
  assert.equal(r.mq, 300);
  assert.equal(r.litri, 60);
  assert.equal(r.litriConScorta, 69);
  assert.equal(r.secchi, 5);
  assert.equal(r.importo, 2400);
});

test("piastrelle: esempi del bagno della guida (4 e 18 scatole)", () => {
  const pav = calcolaPiastrelle({ mq: 5, sfrido: 10, mqScatola: 1.44, scorta: false, collaKgMq: 0, sacco: 25, prezzoMq: 0 });
  assert.equal(pav.mqConSfrido, 5.5);
  assert.equal(pav.scatole, 4);
  const riv = calcolaPiastrelle({ mq: 17.32, sfrido: 12, mqScatola: 1.08, scorta: true, collaKgMq: 4, sacco: 25, prezzoMq: 30 });
  assert.equal(riv.scatole, 19); // 18 + 1 di scorta
  assert.equal(riv.collaKg, 69.3);
  assert.equal(riv.sacchiColla, 3);
  assert.equal(riv.costoMateriale, 615.6);
});

test("piastrelle: un multiplo esatto non aggiunge una scatola", () => {
  assert.equal(calcolaPiastrelle({ mq: 2.88, sfrido: 0, mqScatola: 1.44, scorta: false, collaKgMq: 0, sacco: 25, prezzoMq: 0 }).scatole, 2);
});

test("IVA: esempio infissi della guida (10.000 di cui 6.000 beni → IVA 1.240)", () => {
  const r = calcolaIva({ tipo: "manutenzione", imponibile: 10000, beniSignificativi: 6000 });
  assert.deepEqual(r.quote, [
    { aliquota: 10, base: 8000, iva: 800 },
    { aliquota: 22, base: 2000, iva: 440 },
  ]);
  assert.equal(r.iva, 1240);
  assert.equal(r.totale, 11240);
  assert.equal(r.eccedenzaBeni, 2000);
});

test("IVA: beni significativi sotto la metà → tutto al 10%", () => {
  const r = calcolaIva({ tipo: "manutenzione", imponibile: 10000, beniSignificativi: 4000 });
  assert.equal(r.iva, 1000);
  assert.equal(r.quote.length, 1);
});

test("IVA: beni oltre il totale vengono limitati al totale", () => {
  const r = calcolaIva({ tipo: "manutenzione", imponibile: 1000, beniSignificativi: 5000 });
  assert.equal(r.iva, 220);
});

test("IVA: altre aliquote e casi senza IVA", () => {
  assert.equal(calcolaIva({ tipo: "ristrutturazione", imponibile: 10000, beniSignificativi: 9000 }).iva, 1000);
  assert.equal(calcolaIva({ tipo: "primaCasa", imponibile: 100000, beniSignificativi: 0 }).iva, 4000);
  assert.equal(calcolaIva({ tipo: "nonAbitativo", imponibile: 1000, beniSignificativi: 0 }).totale, 1220);
  const rc = calcolaIva({ tipo: "reverseCharge", imponibile: 1000, beniSignificativi: 0 });
  assert.equal(rc.totale, 1000);
  assert.match(rc.dicitura ?? "", /Inversione contabile/);
  assert.equal(calcolaIva({ tipo: "forfettario", imponibile: 1000, beniSignificativi: 0 }).iva, 0);
});

test("ricarico e margine: esempio del miscelatore della guida", () => {
  const r = calcolaRicarico({ costo: 100, modo: "ricarico", valore: 30 });
  assert.equal(r.prezzo, 130);
  assert.equal(r.margine, 23.1);
  const m = calcolaRicarico({ costo: 100, modo: "margine", valore: 30 });
  assert.equal(m.prezzo, 142.86);
  assert.equal(m.ricarico, 42.9);
  const p = calcolaRicarico({ costo: 100, modo: "prezzo", valore: 125 });
  assert.equal(p.ricarico, 25);
  assert.equal(p.margine, 20);
  assert.equal(calcolaRicarico({ costo: 100, modo: "margine", valore: 100 }).valido, false);
});

test("massetto: 70 mq da 5 cm", () => {
  const r = calcolaMassetto({ mq: 70, spessoreCm: 5, consumo: 20, sacco: 25, prezzoMq: 19 });
  assert.equal(r.volumeM3, 3.5);
  assert.equal(r.kg, 7000);
  assert.equal(r.sacchi, 280);
  assert.equal(r.importo, 1330);
  assert.equal(r.settimaneAsciugatura, 5);
});

test("fmt: punto delle migliaia anche a 4 cifre, virgola decimale", () => {
  assert.equal(fmt(2000), "2.000,00");
  assert.equal(fmt(11240), "11.240,00");
  assert.equal(fmt(1234567.891), "1.234.567,89");
  assert.equal(fmt(51.14), "51,14");
  assert.equal(fmt(7000, 0), "7.000");
  assert.equal(fmt(-0.001), "0,00");
});
