// PREZZARIO-3: le tabelle /incorpora/prezzi/<slug>/ da mettere in un iframe su
// altri siti. HTML statico con lo stile dentro: niente script, niente cookie.
// Sono le uniche pagine che un altro sito può incorniciare (vercel.json).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FONTI_PREZZARI, LICENZA_DATI_PREVAI } from "../src/data/prezzari/fonti.ts";
import { NOME_ARCHIVIO, PAGINE_PREZZI, REGIONI_PREZZI, type PaginaPrezzi } from "../src/data/prezzari/pagine.ts";
import type { Lavorazione, RegioneImportata } from "../src/data/prezzari/tipi.ts";
import { lavorazioniDi, pathIncorpora, pathPagina, prezzo, senzaUtile, titoloIncorpora, unita, vociDi } from "../src/lib/prezzi-ufficiali.ts";

const esc = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const link = (url: string, testo: string) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(testo)}</a>`;

const STILE = `@font-face{font-family:Figtree;src:url(/fonts/figtree-latin-wght-normal.woff2) format("woff2");font-weight:300 900;font-display:swap}
*{box-sizing:border-box;margin:0}
body{font:500 14px/1.45 Figtree,system-ui,sans-serif;color:#393a3d;background:#fff;padding:16px}
h1{font-size:17px;font-weight:800;line-height:1.3;color:#101031;margin-bottom:10px}
table{width:100%;border-collapse:collapse}
th,td{text-align:left;vertical-align:top;padding:9px 0 9px 14px;border-top:1px solid #dfe1e6}
th:first-child{padding-left:0}
thead th{border-top:0;font-size:12.5px;font-weight:700;color:#6b6c72}
tbody th{font-weight:600;color:#101031}
.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
td.n{font-weight:800;color:#101031}
td.a{font-weight:500;color:#6b6c72}
small{display:block;font-size:12.5px;font-weight:500;color:#6b6c72}
footer{border-top:1px solid #dfe1e6;padding-top:10px;font-size:12.5px;color:#6b6c72}
a{color:#101031;font-weight:600;text-underline-offset:2px}
@media(max-width:480px){tr{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid #dfe1e6;padding:9px 0}thead tr{border-top:0;padding-top:0}thead th:first-child{display:none}tbody th{grid-column:1/-1}th,td{border:0;padding:0 0 4px}.n{text-align:left}}`;

function cella(l: Lavorazione, r: RegioneImportata): string {
  const scelta = l.regioni[r];
  if ("assente" in scelta) return `<td class="n a">${scelta.assente === "nessuna-voce" ? "nessuna voce" : "non confrontabile"}</td>`;
  const voci = vociDi(l, r);
  return `<td class="n">${prezzo({ min: Math.min(...voci.map((v) => v.min)), max: Math.max(...voci.map((v) => v.max)) })}</td>`;
}

export function htmlIncorpora(p: PaginaPrezzi): string {
  const fonti = REGIONI_PREZZI.map((r) => FONTI_PREZZARI[r]);
  const titolo = titoloIncorpora(p), pagina = `https://prevai.it${pathPagina(p)}`;
  const righe = lavorazioniDi(p).map((l) => `<tr><th scope="row">${esc(l.nome)} <small>${esc(unita(l.um))}${l.nota ? `. ${esc(l.nota)}` : ""}</small></th>${REGIONI_PREZZI.map((r) => cella(l, r)).join("")}</tr>`);
  return `<!doctype html>
<html lang="it-IT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,follow">
<title>${esc(titolo)} | prevai</title>
<style>${STILE}</style>
</head>
<body>
<h1>${esc(titolo)}</h1>
<table>
<thead><tr><th scope="col">Lavoro</th>${fonti.map((f) => `<th scope="col" class="n">${f.regione} ${f.edizione}</th>`).join("")}</tr></thead>
<tbody>
${righe.join("\n")}
</tbody>
</table>
<footer>
<p>Prezzi per lavori pubblici, IVA esclusa, ${senzaUtile(p) ? "con le spese generali ma senza l'utile d'impresa" : "con spese generali e utile d'impresa"}. Due cifre: il prezzo più basso e il più alto del prezzario.</p>
<p>Fonte: ${fonti.map((f) => link(f.url, `${f.ente}, prezzario ${f.edizione}`)).join("; ")}. Elaborazione ${link(pagina, `${NOME_ARCHIVIO} — PrevAI`)}, ${link(LICENZA_DATI_PREVAI.url, LICENZA_DATI_PREVAI.nome)}.</p>
</footer>
</body>
</html>
`;
}

/** Scrive una tabella per pagina di lavori. Restituisce quante. */
export function scriviIncorpora(dist: string): number {
  for (const p of PAGINE_PREZZI) {
    const cartella = join(dist, pathIncorpora(p));
    mkdirSync(cartella, { recursive: true });
    writeFileSync(join(cartella, "index.html"), htmlIncorpora(p), "utf8");
  }
  return PAGINE_PREZZI.length;
}
