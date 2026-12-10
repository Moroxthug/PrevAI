// FUNNEL-1: il primo contatto prende pagina, sito di provenienza e UTM, nient'altro.
import test from "node:test";
import assert from "node:assert/strict";
import { leggiPrimoContatto } from "./primo-contatto.ts";

const ora = new Date("2026-12-10T08:00:00Z");

test("articolo da Google: pagina e sito di provenienza", () => {
  const pc = leggiPrimoContatto({ pathname: "/blog/quanto-costa-ponteggio/", search: "", host: "prevai.it" }, "https://www.google.com/", ora);
  assert.deepEqual(pc, { pagina: "/blog/quanto-costa-ponteggio/", provenienza: "www.google.com", utmSource: undefined, utmMedium: undefined, utmCampaign: undefined, primaVisita: "2026-12-10T08:00:00.000Z" });
});

test("UTM dalla query string, provenienza interna ignorata", () => {
  const pc = leggiPrimoContatto({ pathname: "/", search: "?utm_source=newsletter&utm_medium=email&utm_campaign=dic", host: "prevai.it" }, "https://prevai.it/blog/", ora);
  assert.equal(pc?.provenienza, undefined);
  assert.equal(pc?.utmSource, "newsletter");
  assert.equal(pc?.utmCampaign, "dic");
});

test("le aree interne non sono un primo contatto", () => {
  for (const p of ["/dashboard", "/dashboard/quotes", "/sign-up/", "/onboarding", "/p/abc"]) {
    assert.equal(leggiPrimoContatto({ pathname: p, search: "", host: "prevai.it" }, "", ora), null, p);
  }
});

test("un referrer rotto non fa danni", () => {
  const pc = leggiPrimoContatto({ pathname: "/strumenti/", search: "", host: "prevai.it" }, "non un url", ora);
  assert.equal(pc?.provenienza, undefined);
});
