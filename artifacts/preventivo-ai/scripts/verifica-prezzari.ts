// Primo passo del build: ferma il deploy se un prezzo dei prezzari regionali
// non ha fonte, atto, licenza, codice o testo ufficiale.
import { readFileSync } from "node:fs";
import { LAVORAZIONI } from "../src/data/prezzari/corrispondenze.ts";
import { estraiPerPagine } from "../src/data/prezzari/estratto.ts";
import { FONTI_PREZZARI } from "../src/data/prezzari/fonti.ts";
import { PAGINE_PREZZI } from "../src/data/prezzari/pagine.ts";
import { problemiPrezzari } from "../src/data/prezzari/verifica.ts";

const valori = JSON.parse(readFileSync(new URL("../src/data/prezzari/valori.json", import.meta.url), "utf8"));
const problemi = problemiPrezzari(FONTI_PREZZARI, LAVORAZIONI, valori);
const pagine = JSON.parse(readFileSync(new URL("../src/data/prezzari/prezzi-pagine.json", import.meta.url), "utf8"));
if (JSON.stringify(pagine) !== JSON.stringify(estraiPerPagine(valori))) problemi.push("prezzi-pagine.json non coincide con valori.json: rilancia scripts/importa-prezzari.ts");
const inPagina = PAGINE_PREZZI.flatMap((p) => p.lavorazioni);
for (const l of LAVORAZIONI) {
  const volte = inPagina.filter((id) => id === l.id).length;
  if (volte !== 1) problemi.push(`${l.id}: in ${volte} pagine di pagine.ts, deve stare in una`);
}
for (const id of inPagina) if (!LAVORAZIONI.some((l) => l.id === id)) problemi.push(`pagine.ts: lavorazione sconosciuta ${id}`);
if (problemi.length) {
  console.error(`Prezzari regionali: ${problemi.length} problemi, build fermato.\n${problemi.join("\n")}`);
  process.exit(1);
}
console.log(`Prezzari regionali: ${LAVORAZIONI.length} lavorazioni, ${valori.voci.length} voci, tutte con fonte.`);
