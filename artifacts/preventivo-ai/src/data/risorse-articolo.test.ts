// SEO-BASE-1: i link agli strumenti gratuiti in fondo agli articoli del blog.
import test from "node:test";
import assert from "node:assert/strict";
import { BLOG_ARTICLES } from "./blog-data.ts";
import { STRUMENTI } from "./strumenti.ts";
import { MODELLI_WORD } from "./modelli-word.ts";
import { risorsePerArticolo } from "./risorse-articolo.ts";

test("l'articolo guida porta prima al suo calcolatore", () => {
  const r = risorsePerArticolo("quanto-costa-massetto", []);
  assert.equal(r[0]?.href, "/strumenti/calcolo-massetto/");
});

test("il modello Word che indica l'articolo è collegato", () => {
  const r = risorsePerArticolo("fac-simile-preventivo-idraulico", ["idraulico"]);
  assert.ok(r.some((x) => x.titolo.startsWith("Modello preventivo idraulico")));
});

test("il modello generico non si aggancia per settore", () => {
  assert.deepEqual(risorsePerArticolo("articolo-inesistente", ["come-fare-preventivo"]), []);
});

test("al massimo 2 calcolatori e 1 modello per articolo", () => {
  for (const a of BLOG_ARTICLES) {
    const r = risorsePerArticolo(a.slug, a.relatedSectors);
    assert.ok(r.filter((x) => x.href.startsWith("/strumenti/")).length <= 2, a.slug);
    assert.ok(r.filter((x) => x.href.startsWith("/preventivi/")).length <= 1, a.slug);
  }
});

test("ogni guida dei calcolatori e ogni articolo dei modelli esiste nel blog", () => {
  const slugs = new Set(BLOG_ARTICLES.map((a) => a.slug));
  for (const s of STRUMENTI) for (const g of s.guide) assert.ok(slugs.has(g.slug), g.slug);
  for (const m of MODELLI_WORD) if (m.articolo) assert.ok(slugs.has(m.articolo), m.articolo);
});
