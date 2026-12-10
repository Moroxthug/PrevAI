// FUNNEL-1: pubblico degli articoli e invito per i clienti finali.
import test from "node:test";
import assert from "node:assert/strict";
import { BLOG_ARTICLES } from "./blog-data.ts";
import { ARTICOLI_PER_CLIENTI, RICHIESTE_CLIENTI_ATTIVE, invitoClienti, pubblicoArticolo } from "./funnel.ts";

test("ogni articolo scelto a mano per i clienti esiste nel blog", () => {
  const slugs = new Set(BLOG_ARTICLES.map((a) => a.slug));
  for (const s of ARTICOLI_PER_CLIENTI) assert.ok(slugs.has(s), s);
});

test("quanto costa = clienti, fac simile e modelli = imprese", () => {
  assert.equal(pubblicoArticolo("quanto-costa-ponteggio", "Prezzi"), "clienti");
  assert.equal(pubblicoArticolo("come-capire-preventivo-gonfiato", "Consigli"), "clienti");
  assert.equal(pubblicoArticolo("fac-simile-preventivo-idraulico", "Tool"), "imprese");
  assert.equal(pubblicoArticolo("ricarico-margine-artigiano", "Business"), "imprese");
});

test("finché l'inoltro è spento nessun invito porta a /richiedi-preventivo/", () => {
  assert.equal(RICHIESTE_CLIENTI_ATTIVE, false);
  for (const a of BLOG_ARTICLES) {
    if (pubblicoArticolo(a.slug, a.category) !== "clienti") continue;
    const i = invitoClienti(a.slug, a.relatedSectors[0]);
    assert.ok(!i.primario.href.includes("richiedi-preventivo"), a.slug);
    assert.notEqual(i.primario.href, `/blog/${a.slug}/`, `${a.slug} rimanda a se stesso`);
  }
});
