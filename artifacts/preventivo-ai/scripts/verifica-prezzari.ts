// Primo passo del build: ferma il deploy se un prezzo dei prezzari regionali
// non ha fonte, atto, licenza, codice o testo ufficiale.
import { readFileSync } from "node:fs";
import { LAVORAZIONI } from "../src/data/prezzari/corrispondenze.ts";
import { FONTI_PREZZARI } from "../src/data/prezzari/fonti.ts";
import { problemiPrezzari } from "../src/data/prezzari/verifica.ts";

const valori = JSON.parse(readFileSync(new URL("../src/data/prezzari/valori.json", import.meta.url), "utf8"));
const problemi = problemiPrezzari(FONTI_PREZZARI, LAVORAZIONI, valori);
if (problemi.length) {
  console.error(`Prezzari regionali: ${problemi.length} problemi, build fermato.\n${problemi.join("\n")}`);
  process.exit(1);
}
console.log(`Prezzari regionali: ${LAVORAZIONI.length} lavorazioni, ${valori.voci.length} voci, tutte con fonte.`);
