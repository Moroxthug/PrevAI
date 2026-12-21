// MOTORE-1 (docs/PIANO-AZIONE.md riga 90): i prezzari regionali per il motore dei preventivi.
//
// I numeri ufficiali stanno in artifacts/preventivo-ai/src/data/prezzari/ (PREZZARIO-1): valori.json
// copiato dai file delle regioni, corrispondenze.ts scritto a mano. Il server non può importare
// quel pacchetto, quindi questo script ne ricava un file solo, piccolo, con quello che serve a
// prezzare una voce: nome della lavorazione, unità e prezzo per regione (e per provincia dove il
// prezzario li distingue). Nessun numero nasce qui.
//
//   pnpm --filter @workspace/api-server prezzario-motore        # riscrive src/quotes/engine/prezzario-dati.ts
//   pnpm --filter @workspace/api-server test scripts/prezzario-motore   # controlla che sia aggiornato
//
// Va rilanciato ogni volta che cambiano corrispondenze.ts o valori.json.

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SOURCE_DIR = path.resolve(HERE, "../../preventivo-ai/src/data/prezzari");
export const OUTPUT_PATH = path.resolve(HERE, "../src/quotes/engine/prezzario-dati.ts");

type RegioneImportata = string;
type VociRegione = { codici: string[] } | { assente: string };
type Lavorazione = { id: string; nome: string; mestiere: string; um: string; regioni: Record<RegioneImportata, VociRegione>; nota?: string };
type Fonte = { regione: string; edizione: number };
type Valore = { regione: RegioneImportata; codice: string; um: string; min: number; max: number; utileCompreso: boolean; province?: Record<string, number> };

/** Le province con un prezzo proprio (oggi solo la Toscana), come le scrive il file ufficiale. Lo script gira con node, senza i pacchetti del workspace. */
const SIGLE: Record<string, string> = {
  Arezzo: "AR", Firenze: "FI", Grosseto: "GR", Livorno: "LI", Lucca: "LU", "Massa-Carrara": "MS", Pisa: "PI", Pistoia: "PT", Prato: "PO", Siena: "SI",
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const senzaEdizione = (codice: string) => codice.replace(/^TOS\d\d_/, "");

export async function buildPrezzarioMotore(): Promise<string> {
  const load = async <T>(file: string): Promise<T> => (await import(pathToFileURL(path.join(SOURCE_DIR, file)).href)) as T;
  const { LAVORAZIONI } = await load<{ LAVORAZIONI: Lavorazione[] }>("corrispondenze.ts");
  const { FONTI_PREZZARI } = await load<{ FONTI_PREZZARI: Record<RegioneImportata, Fonte> }>("fonti.ts");
  const valori = JSON.parse(readFileSync(path.join(SOURCE_DIR, "valori.json"), "utf8")) as { voci: Valore[] };
  const perCodice = new Map(valori.voci.map((v) => [`${v.regione}:${senzaEdizione(v.codice)}`, v]));

  const fonti: Record<string, { nome: string; edizione: number }> = {};
  for (const f of Object.values(FONTI_PREZZARI)) fonti[f.regione] = { nome: `Prezzario ${f.regione} ${f.edizione}`, edizione: f.edizione };

  const voci = LAVORAZIONI.map((l) => {
    const prezzi: Record<string, { min: number; max: number; varianti: number; utile: boolean; province?: Record<string, number> }> = {};
    for (const [chiave, r] of Object.entries(l.regioni)) {
      if (!("codici" in r)) continue;
      const righe = r.codici.map((c) => {
        const v = perCodice.get(`${chiave}:${c}`);
        if (!v) throw new Error(`Voce ${chiave}:${c} di "${l.id}" non trovata in valori.json`);
        return v;
      });
      const regione = FONTI_PREZZARI[chiave]?.regione;
      if (!regione) throw new Error(`Regione senza fonte: ${chiave}`);
      // Dove il prezzario ha un prezzo per provincia, più varianti della stessa lavorazione si mediano provincia per provincia.
      let province: Record<string, number> | undefined;
      if (righe.every((v) => v.province)) {
        province = {};
        for (const nome of Object.keys(righe[0]!.province!)) {
          const sigla = SIGLE[nome];
          if (!sigla) throw new Error(`Provincia non riconosciuta: ${nome}`);
          const valoriProvincia = righe.map((v) => v.province![nome]).filter((n): n is number => typeof n === "number");
          if (valoriProvincia.length === righe.length) province[sigla] = round2(valoriProvincia.reduce((a, b) => a + b, 0) / righe.length);
        }
      }
      prezzi[regione] = {
        min: Math.min(...righe.map((v) => v.min)),
        max: Math.max(...righe.map((v) => v.max)),
        varianti: righe.length,
        utile: righe.every((v) => v.utileCompreso),
        ...(province && Object.keys(province).length > 0 ? { province } : {}),
      };
    }
    return { id: l.id, nome: l.nome, um: l.um, ...(l.nota ? { nota: l.nota } : {}), prezzi };
  }).filter((v) => Object.keys(v.prezzi).length > 0);

  return `// GENERATO da scripts/prezzario-motore.ts — non modificare a mano.
// Fonte: artifacts/preventivo-ai/src/data/prezzari/ (valori ufficiali delle regioni, PREZZARIO-1).
//   pnpm --filter @workspace/api-server prezzario-motore

export type VocePrezzario = {
  id: string;
  nome: string;
  um: string;
  /** In cosa differiscono le voci delle regioni: il prezzo vale solo se il lavoro ha lo stesso contenuto. */
  nota?: string;
  /** Per regione: forbice in euro IVA esclusa, quante varianti della voce media, se comprende l'utile d'impresa, prezzo per sigla di provincia. */
  prezzi: Record<string, { min: number; max: number; varianti: number; utile: boolean; province?: Record<string, number> }>;
};

export const FONTI_PREZZARIO: Record<string, { nome: string; edizione: number }> = ${JSON.stringify(fonti, null, 2)};

export const VOCI_PREZZARIO: VocePrezzario[] = ${JSON.stringify(voci)};
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = await buildPrezzarioMotore();
  if (process.argv.includes("--write")) {
    writeFileSync(OUTPUT_PATH, out);
    console.log(`Scritto ${path.relative(process.cwd(), OUTPUT_PATH)}`);
  } else {
    process.stdout.write(out);
  }
}
