// PREZZARIO-2: quello che le pagine /prezzi/, il prerender e il CSV hanno in
// comune. Nessun prezzo calcolato: solo valori dei prezzari e differenze tra
// voci con lo stesso contenuto.
import { LAVORAZIONI } from "@/data/prezzari/corrispondenze";
import type { VocePagina } from "@/data/prezzari/estratto";
import { FONTI_PREZZARI, LICENZA_DATI_PREVAI } from "@/data/prezzari/fonti";
import { GRUPPI_PREZZI, NOME_ARCHIVIO, PAGINE_PREZZI, PREZZI_AGGIORNATI, REGIONI_PREZZI, SEO_PREZZI, type PaginaPrezzi } from "@/data/prezzari/pagine";
import vociPagine from "@/data/prezzari/prezzi-pagine.json";
import type { Lavorazione, MotivoAssenza, RegioneImportata, UnitaMisura } from "@/data/prezzari/tipi";

const BASE_URL = "https://prevai.it";
const VOCI = vociPagine as VocePagina[];
const perCodice = new Map(VOCI.map((v) => [`${v.regione}:${v.codice.replace(/^TOS\d\d_/, "")}`, v]));
const perId = new Map(LAVORAZIONI.map((l) => [l.id, l]));

const formato = new Intl.NumberFormat("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" } as Intl.NumberFormatOptions);
export const euro = (n: number) => `${formato.format(n)} €`;
export const prezzo = (v: { min: number; max: number }) => (v.min === v.max ? euro(v.min) : `${formato.format(v.min)}–${euro(v.max)}`);
export const unita = (um: UnitaMisura) => (um === "cad" ? "a pezzo" : `al ${um}`);

export const ASSENZA: Record<MotivoAssenza, string> = {
  "nessuna-voce": "Nel prezzario non c'è una voce per questo lavoro.",
  "unita-diversa": "Il prezzario usa un'altra unità di misura: il prezzo non si può confrontare.",
  "contenuto-diverso": "Il prezzario ha solo voci che comprendono altro: il prezzo non si può confrontare.",
};

export const lavorazioniDi = (p: PaginaPrezzi): Lavorazione[] => p.lavorazioni.map((id) => perId.get(id)!);

export function vociDi(l: Lavorazione, regione: RegioneImportata): VocePagina[] {
  const r = l.regioni[regione];
  return "codici" in r ? r.codici.map((c) => perCodice.get(`${regione}:${c}`)!) : [];
}

/** Puglia rispetto alla Toscana, solo quando le due voci hanno lo stesso contenuto. */
export function differenza(l: Lavorazione): number | null {
  if (l.nota) return null;
  const t = vociDi(l, "toscana"), p = vociDi(l, "puglia");
  if (t.length !== 1 || p.length !== 1) return null;
  return Math.round((p[0].min / ((t[0].min + t[0].max) / 2) - 1) * 100);
}

/** Come sono cambiati i prezzi dall'edizione precedente, per le voci rimaste uguali nel testo. */
export function variazioneAnnua(regione: RegioneImportata) {
  const v = VOCI.filter((x) => x.regione === regione && x.precedente)
    .map((x) => ((x.min + x.max) / (x.precedente!.min + x.precedente!.max) - 1) * 100)
    .sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return {
    voci: v.length,
    salite: v.filter((x) => x > 0.05).length,
    scese: v.filter((x) => x < -0.05).length,
    mediana: v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2,
    edizione: FONTI_PREZZARI[regione].edizione - 1,
  };
}

export const percento = (n: number, cifre = 0) => `${n > 0 ? "+" : ""}${n.toLocaleString("it-IT", { maximumFractionDigits: cifre })}%`;

export const paginePerGruppo = () => GRUPPI_PREZZI.map((gruppo) => ({ gruppo, pagine: PAGINE_PREZZI.filter((p) => p.gruppo === gruppo) }));

export const TOTALI = { lavorazioni: LAVORAZIONI.length, voci: VOCI.length };

/** La riga da copiare per citare una pagina. */
export function citazione(path: string, regioni: readonly RegioneImportata[]) {
  const fonti = regioni.map((r) => `${FONTI_PREZZARI[r].attribuzione} (${FONTI_PREZZARI[r].atto})`).join("; ");
  return `Fonte: ${fonti}. Elaborazione PrevAI, "${NOME_ARCHIVIO}", prevai.it${path} (${LICENZA_DATI_PREVAI.nome}).`;
}

export const CSV_COMPLETO = "/prezzi/dati/prezzi-ufficiali-dei-lavori.csv";
export const csvDi = (slug: string) => `/prezzi/dati/${slug}.csv`;

export const pathPagina = (p: PaginaPrezzi) => `/prezzi/${p.slug}/`;
export const pathIncorpora = (p: PaginaPrezzi) => `/incorpora/prezzi/${p.slug}/`;
export const pathRegione = (r: RegioneImportata) => `/prezzi/regione/${r}/`;

export const titoloIncorpora = (p: PaginaPrezzi) => `${p.nome}: prezzi ufficiali`;

/** Vero quando il prezzario dà il prezzo senza utile d'impresa (i ponteggi). */
export const senzaUtile = (p: PaginaPrezzi) => lavorazioniDi(p).some((l) => REGIONI_PREZZI.some((r) => vociDi(l, r).some((v) => !v.utileCompreso)));

/** Altezza dell'iframe: la tabella intera in una colonna larga circa 640 px. */
export const altezzaIncorpora = (p: PaginaPrezzi) => 240 + lavorazioniDi(p).reduce((h, l) => h + (l.nota ? 78 : 60), 0);

/**
 * Il codice da incollare. Il link sta fuori dall'iframe, perché quelli dentro
 * non contano, e porta il nome dell'archivio: Google considera spam i link dei
 * widget scritti con le parole chiave.
 */
export const codiceIncorpora = (p: PaginaPrezzi) =>
  `<iframe src="${BASE_URL}${pathIncorpora(p)}" title="${titoloIncorpora(p)}" width="100%" height="${altezzaIncorpora(p)}" style="border:1px solid #dfe1e6;border-radius:12px" loading="lazy"></iframe>
<p>Fonte: <a href="${BASE_URL}${pathPagina(p)}">${NOME_ARCHIVIO} — PrevAI</a></p>`;

type Schema = { "@context": string; "@type": string; [k: string]: unknown };

/** JSON-LD identico nella pagina e nel prerender. */
function schema(path: string, nome: string, descrizione: string, csv: string, regioni: readonly RegioneImportata[], briciole: [string, string][]): Schema[] {
  const url = `${BASE_URL}${path}`;
  return [
    {
      "@context": "https://schema.org",
      "@type": "Dataset",
      name: nome,
      description: descrizione,
      url,
      inLanguage: "it",
      isAccessibleForFree: true,
      license: LICENZA_DATI_PREVAI.url,
      creator: { "@type": "Organization", name: "PrevAI", url: BASE_URL },
      dateModified: PREZZI_AGGIORNATI,
      spatialCoverage: regioni.map((r) => ({ "@type": "Place", name: `${FONTI_PREZZARI[r].regione}, Italia` })),
      isBasedOn: regioni.map((r) => FONTI_PREZZARI[r].url),
      variableMeasured: "Prezzo in euro per unità di misura, IVA esclusa",
      distribution: [{ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: `${BASE_URL}${csv}` }],
      ...(path === "/prezzi/" ? {} : { isPartOf: { "@type": "Dataset", name: NOME_ARCHIVIO, url: `${BASE_URL}/prezzi/`, description: SEO_PREZZI.indice.description } }),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: ([["Home", "/"], ...briciole] as [string, string][]).map(([name, p], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${BASE_URL}${p}` })),
    },
  ];
}

export interface TestaPagina {
  path: string;
  title: string;
  h1: string;
  description: string;
  jsonLd: Schema[];
}

export function testaIndice(): TestaPagina {
  const s = SEO_PREZZI.indice;
  return { path: "/prezzi/", ...s, jsonLd: schema("/prezzi/", NOME_ARCHIVIO, s.description, CSV_COMPLETO, REGIONI_PREZZI, [["Prezzi ufficiali", "/prezzi/"]]) };
}

export function testaLavori(p: PaginaPrezzi): TestaPagina {
  const s = SEO_PREZZI.pagina(p), path = pathPagina(p);
  return { path, ...s, jsonLd: schema(path, s.h1, s.description, csvDi(p.slug), REGIONI_PREZZI, [["Prezzi ufficiali", "/prezzi/"], [p.nome, path]]) };
}

export function testaRegione(r: RegioneImportata): TestaPagina {
  const f = FONTI_PREZZARI[r], s = SEO_PREZZI.regione(f.regione, f.edizione), path = pathRegione(r);
  return { path, ...s, jsonLd: schema(path, s.h1, s.description, csvDi(`regione-${r}`), [r], [["Prezzi ufficiali", "/prezzi/"], [`Prezzario ${f.regione}`, path]]) };
}
