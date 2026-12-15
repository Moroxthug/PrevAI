// Edizioni ufficiali da cui importiamo i valori. Le altre regioni, e perché per
// ora hanno solo il link: docs/seo/PREZZARI-FONTI.md.
import type { FontePrezzario, RegioneImportata } from "./tipi.ts";

const CC_BY = "https://creativecommons.org/licenses/by/4.0/deed.it";

export const FONTI_PREZZARI: Record<RegioneImportata, FontePrezzario> = {
  toscana: {
    regione: "Toscana",
    edizione: 2027,
    ente: "Regione Toscana",
    atto: "DGR n. 1500 del 30/11/2026",
    validita: "dal 1° gennaio al 31 dicembre 2027, con uso transitorio fino al 30 giugno 2028",
    licenza: "CC BY 4.0",
    licenzaUrl: CC_BY,
    url: "https://dati.toscana.it/dataset/prezzario-lavori-2027",
    attribuzione: "Regione Toscana, Prezzario dei lavori 2027, licenza CC BY 4.0",
    speseGenerali: 16,
    utile: 10,
    forbice: "prezzo più basso e più alto tra le 10 province",
  },
  puglia: {
    regione: "Puglia",
    edizione: 2026,
    ente: "Regione Puglia",
    atto: "DGR n. 774 del 16/06/2026",
    validita: "dal 1° luglio al 31 dicembre 2026, con uso transitorio fino al 30 giugno 2027",
    licenza: "CC BY 4.0",
    licenzaUrl: CC_BY,
    url: "https://dati.puglia.it/ckan/dataset/prezzario-regione-puglia-2026",
    attribuzione: "Regione Puglia, Prezzario regionale 2026, licenza CC BY 4.0",
    speseGenerali: 15,
    utile: 10,
    forbice: "prezzo unico regionale",
  },
};

/** Licenza dei dati pubblicati da noi (decisione D21, 14/12/2026). */
export const LICENZA_DATI_PREVAI = {
  nome: "CC BY 4.0",
  url: CC_BY,
  condizione: "Riuso libero, anche commerciale, con un link a PrevAI e alla fonte regionale.",
} as const;
