// PREZZARIO-2: i CSV di /prezzi/dati/, con i testi ufficiali interi. Punto e
// virgola, virgola decimale e BOM: si apre bene in Excel italiano.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LAVORAZIONI } from "../src/data/prezzari/corrispondenze.ts";
import { FONTI_PREZZARI, LICENZA_DATI_PREVAI } from "../src/data/prezzari/fonti.ts";
import { PAGINE_PREZZI, REGIONI_PREZZI } from "../src/data/prezzari/pagine.ts";
import type { RegioneImportata, ValoriImportati } from "../src/data/prezzari/tipi.ts";

const COLONNE = ["lavoro", "regione", "edizione", "atto", "codice", "voce", "articolo", "unita", "prezzo_min_eur", "prezzo_max_eur", "iva", "utile_compreso", "nota", "fonte", "licenza_fonte", "pagina", "licenza_dati"];

const cella = (x: string | number) => {
  const s = typeof x === "number" ? x.toFixed(2).replace(".", ",") : x;
  return /[";\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

/** Scrive un CSV per pagina, uno per regione e quello completo. Restituisce quanti. */
export function scriviCsvPrezzi(cartella: string): number {
  const valori = JSON.parse(readFileSync(new URL("../src/data/prezzari/valori.json", import.meta.url), "utf8")) as ValoriImportati;
  const voci = new Map(valori.voci.map((v) => [`${v.regione}:${v.codice.replace(/^TOS\d\d_/, "")}`, v]));
  mkdirSync(cartella, { recursive: true });
  const scrivi = (nome: string, pagine: typeof PAGINE_PREZZI, regioni: readonly RegioneImportata[]) => {
    const righe = pagine.flatMap((p) =>
      p.lavorazioni.flatMap((id) => {
        const l = LAVORAZIONI.find((x) => x.id === id)!;
        return regioni.flatMap((r) => {
          const scelta = l.regioni[r], f = FONTI_PREZZARI[r];
          if (!("codici" in scelta)) return [];
          return scelta.codici.map((c) => {
            const v = voci.get(`${r}:${c}`)!;
            return [l.nome, f.regione, String(f.edizione), f.atto, v.codice, v.voce, v.articolo, v.um, v.min, v.max, "esclusa", v.utileCompreso ? "sì" : "no", l.nota ?? "", f.url, f.licenza, `https://prevai.it/prezzi/${p.slug}/#${l.id}`, LICENZA_DATI_PREVAI.nome];
          });
        });
      }),
    );
    if (!righe.length) throw new Error(`CSV ${nome}: nessuna riga`);
    writeFileSync(join(cartella, `${nome}.csv`), "\ufeff" + [COLONNE, ...righe].map((r) => r.map(cella).join(";")).join("\r\n") + "\r\n", "utf8");
  };
  scrivi("prezzi-ufficiali-dei-lavori", PAGINE_PREZZI, REGIONI_PREZZI);
  for (const p of PAGINE_PREZZI) scrivi(p.slug, [p], REGIONI_PREZZI);
  for (const r of REGIONI_PREZZI) scrivi(`regione-${r}`, PAGINE_PREZZI, [r]);
  return PAGINE_PREZZI.length + REGIONI_PREZZI.length + 1;
}
