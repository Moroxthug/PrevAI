// PREZZARIO-2: la parte di valori.json che serve alle pagine /prezzi/. I testi
// ufficiali interi pesano ~40 kB gzip e stanno nel CSV; qui c'è solo l'inizio.
// Lo scrive scripts/importa-prezzari.ts; il build si ferma se non coincide.
import type { RegioneImportata, UnitaMisura, ValoriImportati } from "./tipi.ts";

export interface VocePagina {
  regione: RegioneImportata;
  codice: string;
  testo: string;
  um: UnitaMisura;
  min: number;
  max: number;
  utileCompreso: boolean;
  precedente?: { edizione: number; min: number; max: number };
}

const taglia = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, s.lastIndexOf(" ", n)).replace(/[\s,;:(–-]+$/, "")}…`);

export function estraiPerPagine(valori: ValoriImportati): VocePagina[] {
  return valori.voci.map((v) => ({
    regione: v.regione,
    codice: v.codice,
    // L'articolo pugliese è solo la variante ("spessore 10 cm"): serve anche la voce.
    testo: v.regione === "toscana" ? taglia(v.articolo, 200) : [taglia(v.voce, 150), v.articolo === "vedi voce" ? "" : taglia(v.articolo, 110)].filter(Boolean).join(" — "),
    um: v.um,
    min: v.min,
    max: v.max,
    utileCompreso: v.utileCompreso,
    ...(v.precedente ? { precedente: v.precedente } : {}),
  }));
}
