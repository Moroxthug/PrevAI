// Importa dai file ufficiali i testi e i prezzi delle voci scelte in
// src/data/prezzari/corrispondenze.ts e scrive src/data/prezzari/valori.json.
//
//   npx tsx scripts/importa-prezzari.ts <cartella>
//
// La cartella contiene i file scaricati dalle regioni, che restano fuori dal repo:
//   <cartella>/toscana-2027/**/<Provincia>-Articolo-2027.csv   (una per provincia)
//   <cartella>/toscana-2026/**/<Provincia>-Articolo-2026.csv   (per il confronto con l'anno prima)
//   <cartella>/puglia/puglia26.xlsx
// Si ferma se una voce non c'è, ha un'altra unità, altre percentuali o non ha prezzo.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { estraiPerPagine } from "../src/data/prezzari/estratto.ts";
import { createRequire } from "node:module";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LAVORAZIONI } from "../src/data/prezzari/corrispondenze.ts";
import { FONTI_PREZZARI } from "../src/data/prezzari/fonti.ts";
import type { RegioneImportata, UnitaMisura, ValoreUfficiale, ValoriImportati } from "../src/data/prezzari/tipi.ts";

const cartella = process.argv[2];
if (!cartella) throw new Error("Uso: npx tsx scripts/importa-prezzari.ts <cartella dei file ufficiali>");

const PROVINCE_TOSCANE = 10;
const pulisci = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();
const centesimi = (n: number) => Math.round(n * 100) / 100;
const impronta = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const senzaPrefisso = (codice: string) => codice.replace(/^TOS\d\d_/, "");

function unita(um: unknown): UnitaMisura {
  const u = pulisci(um).toLowerCase();
  if (["m²", "mq", "m2"].includes(u)) return "m²";
  if (["m³", "mc", "m3"].includes(u)) return "m³";
  if (["m", "ml"].includes(u)) return "m";
  if (["cad", "cad."].includes(u)) return "cad";
  throw new Error(`Unità non prevista: "${um}"`);
}

/**
 * Ricalcola il prezzo dal costo con le percentuali dichiarate in fonti.ts e
 * dice se comprende l'utile. Se non torna, la percentuale o la colonna è sbagliata.
 */
function comprendeUtile(regione: RegioneImportata, codice: string, costo: number, prezzo: number): boolean {
  const { speseGenerali, utile } = FONTI_PREZZARI[regione];
  const conSpese = costo * (1 + speseGenerali / 100);
  const tolleranza = Math.max(0.03, prezzo * 0.002);
  if (Math.abs(conSpese * (1 + utile / 100) - prezzo) <= tolleranza) return true;
  if (Math.abs(conSpese - prezzo) <= tolleranza) return false;
  throw new Error(`${regione} ${codice}: costo ${costo} e prezzo ${prezzo} non tornano con ${speseGenerali}% + ${utile}%`);
}

/**
 * Costo di una riga toscana. Dal 2027 le voci di sicurezza (ponteggi) hanno
 * costo e utile vuoti: il costo è il prezzo meno le spese generali (r[10]).
 */
const costoToscano = (r: string[]) => (pulisci(r[7]) ? Number(r[7]) : pulisci(r[9]) ? NaN : Number(r[8]) - Number(r[10]));

/** CSV con separatore | e campi tra virgolette che possono andare a capo. */
function leggiCsv(testo: string): string[][] {
  const righe: string[][] = [];
  let riga: string[] = [];
  let campo = "";
  let virgolette = false;
  for (let i = 0; i < testo.length; i++) {
    const ch = testo[i];
    if (virgolette) {
      if (ch !== '"') campo += ch;
      else if (testo[i + 1] === '"') {
        campo += '"';
        i++;
      } else virgolette = false;
    } else if (ch === '"') virgolette = true;
    else if (ch === "|") {
      riga.push(campo);
      campo = "";
    } else if (ch === "\n") {
      riga.push(campo);
      righe.push(riga);
      riga = [];
      campo = "";
    } else campo += ch;
  }
  if (campo || riga.length) righe.push([...riga, campo]);
  return righe;
}

const codiciRichiesti = (regione: RegioneImportata) =>
  new Set(
    LAVORAZIONI.flatMap((l) => {
      const v = l.regioni[regione];
      return "codici" in v ? v.codici : [];
    }),
  );

const esito: ValoriImportati = { file: { toscana: [], puglia: [] }, voci: [] };

function leggiToscana(anno: number): (ValoreUfficiale & { province: Record<string, number> })[] {
  const codici = codiciRichiesti("toscana");
  const file = readdirSync(join(cartella, `toscana-${anno}`), { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(`-Articolo-${anno}.csv`))
    .sort();
  if (file.length !== PROVINCE_TOSCANE) {
    throw new Error(`Toscana ${anno}: attese ${PROVINCE_TOSCANE} province, trovate ${file.length}`);
  }
  const trovate = new Map<string, ValoreUfficiale & { province: Record<string, number> }>();
  for (const f of file) {
    const contenuto = readFileSync(join(cartella, `toscana-${anno}`, f));
    const provincia = basename(f).replace(/-Articolo.*/, "");
    esito.file.toscana.push({ nome: basename(f), sha256: impronta(contenuto) });
    for (const r of leggiCsv(contenuto.toString("utf8")).slice(1)) {
      const codice = pulisci(r[0]);
      if (!codici.has(senzaPrefisso(codice))) continue;
      const voce = trovate.get(codice) ?? {
        regione: "toscana" as const,
        codice,
        voce: [r[2], r[3], r[4]].map(pulisci).filter(Boolean).join(" — "),
        articolo: pulisci(r[5]),
        um: unita(r[6]),
        min: 0,
        max: 0,
        utileCompreso: comprendeUtile("toscana", codice, costoToscano(r), Number(r[8])),
        province: {},
      };
      voce.province[provincia] = centesimi(Number(r[8]));
      trovate.set(codice, voce);
    }
  }
  for (const v of trovate.values()) {
    const prezzi = Object.values(v.province);
    if (prezzi.length !== PROVINCE_TOSCANE) {
      throw new Error(`Toscana ${v.codice}: prezzo in ${prezzi.length} province su ${PROVINCE_TOSCANE}`);
    }
    v.min = Math.min(...prezzi);
    v.max = Math.max(...prezzi);
  }
  return [...trovate.values()];
}

const parole = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]+/gu));

/** Quota di parole in comune tra due testi, da 0 a 1. */
function somiglianza(a: string, b: string): number {
  const x = parole(a), y = parole(b);
  const comuni = [...x].filter((p) => y.has(p)).length;
  return comuni / (x.size + y.size - comuni);
}

function importaToscana() {
  const { edizione } = FONTI_PREZZARI.toscana;
  const prima = new Map(leggiToscana(edizione - 1).map((v) => [senzaPrefisso(v.codice), v]));
  for (const v of leggiToscana(edizione)) {
    const p = prima.get(senzaPrefisso(v.codice));
    // Il confronto vale solo se la descrizione è la stessa. Nel 2027 la Toscana ha
    // riscritto la punteggiatura e corretto i refusi: si confrontano le parole.
    if (p && p.um === v.um && somiglianza(p.articolo, v.articolo) >= 0.9 && somiglianza(p.voce, v.voce) >= 0.9) {
      v.precedente = { edizione: edizione - 1, min: p.min, max: p.max };
    } else console.warn(`Toscana ${v.codice}: ${p ? "testo cambiato" : "voce nuova"} rispetto al ${edizione - 1}`);
    esito.voci.push(v);
  }
}

function importaPuglia() {
  const codici = codiciRichiesti("puglia");
  // SheetJS è già una dipendenza dell'API: non si aggiunge al sito.
  const richiedi = createRequire(new URL("../../api-server/package.json", import.meta.url));
  const XLSX = richiedi("xlsx");
  const contenuto = readFileSync(join(cartella, "puglia", "puglia26.xlsx"));
  esito.file.puglia.push({ nome: "puglia26.xlsx", sha256: impronta(contenuto) });
  const wb = XLSX.read(contenuto);
  const [testata, ...righe] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {
    header: 1,
    raw: true,
    defval: "",
  }) as unknown[][];
  const colonna = (nome: string) => {
    const i = testata.findIndex((h) => pulisci(h).toLowerCase() === nome);
    if (i < 0) throw new Error(`Puglia: manca la colonna ${nome} (${testata.map(pulisci).join(", ")})`);
    return i;
  };
  const c = {
    codice: colonna("codice_articolo"),
    voce: colonna("voce"),
    articolo: colonna("articolo"),
    um: colonna("um"),
    costo: colonna("totale_parziale"),
    prezzo: colonna("totale_generale"),
  };
  for (const r of righe) {
    const codice = pulisci(r[c.codice]);
    if (!codici.has(codice)) continue;
    const prezzo = centesimi(Number(r[c.prezzo]));
    esito.voci.push({
      regione: "puglia",
      codice,
      voce: pulisci(r[c.voce]),
      articolo: pulisci(r[c.articolo]),
      um: unita(r[c.um]),
      min: prezzo,
      max: prezzo,
      utileCompreso: comprendeUtile("puglia", codice, Number(r[c.costo]), prezzo),
    });
  }
}

importaToscana();
importaPuglia();

const errori: string[] = [];
for (const l of LAVORAZIONI) {
  for (const regione of ["toscana", "puglia"] as const) {
    const v = l.regioni[regione];
    if (!("codici" in v)) continue;
    for (const codice of v.codici) {
      const righe = esito.voci.filter((x) => x.regione === regione && senzaPrefisso(x.codice) === codice);
      if (righe.length !== 1) errori.push(`${l.id} ${regione} ${codice}: ${righe.length} righe nel file ufficiale`);
      else if (righe[0].um !== l.um) errori.push(`${l.id} ${regione} ${codice}: unità ${righe[0].um}, attesa ${l.um}`);
      else if (!(righe[0].min > 0)) errori.push(`${l.id} ${regione} ${codice}: prezzo mancante`);
    }
  }
}
if (errori.length) {
  console.error(errori.join("\n"));
  process.exit(1);
}
esito.voci.sort((a, b) => a.regione.localeCompare(b.regione) || a.codice.localeCompare(b.codice));
const destinazione = fileURLToPath(new URL("../src/data/prezzari/valori.json", import.meta.url));
writeFileSync(destinazione, JSON.stringify(esito, null, 1) + "\n");
writeFileSync(fileURLToPath(new URL("../src/data/prezzari/prezzi-pagine.json", import.meta.url)), JSON.stringify(estraiPerPagine(esito)) + "\n");
console.log(`${LAVORAZIONI.length} lavorazioni, ${esito.voci.length} voci ufficiali → valori.json e prezzi-pagine.json`);
