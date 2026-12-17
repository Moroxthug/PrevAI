import type { IncentiveCatalogItem, QuoteIncentivesData } from "@workspace/db";
import { mostrabileAlCliente, placeMatches } from "./matching.js";

// ── Calcolatore incentivi v1 (widget "Verifica incentivi ora") ───────────────
// Logica presa 1:1 da `POST /api/public/quotes/:id/incentives` di v1 e resa
// funzione pura: stesse regole, stessi campi in uscita (sono quelli salvati in
// `quotes.client_data.incentivesData` e stampati nel PDF).
//
// Aliquote controllate il 17/12/2026 sulle schede dell'Agenzia delle Entrate
// (legge di bilancio 2026, n. 199/2025): ristrutturazione ed ecobonus 50 %
// sulla prima casa del proprietario, 36 % negli altri casi, su 96.000 € di
// spesa; dal 2027 36 % e 30 %. Il bonus barriere del 75 % è finito il
// 31/12/2025: quei lavori rientrano nella ristrutturazione. `totaleLavori` è
// IVA esclusa; la detrazione si calcola sulla spesa IVA compresa.

type TipoImmobile = "prima_casa" | "seconda_casa" | "condominio" | "ufficio" | string;
type ObiettivoLavori = "ristrutturazione" | "efficienza" | "efficienza_energetica" | "barriere" | "barriere_architettoniche" | string;
type FasciaIsee = "sotto_30k" | "sopra_30k" | string;

export interface IncentiveCalcInput {
  totaleLavori: number;
  tipoImmobile?: TipoImmobile;
  obiettivoLavori?: ObiettivoLavori;
  fasciaIsee?: FasciaIsee;
  regione?: string;
  cap?: string;
  /** Anno della spesa (aliquote); di default quello in corso. */
  anno?: number;
  /** Catalogo già filtrato sui bandi non chiusi. */
  catalog: IncentiveCatalogItem[];
}

export interface IncentiveCalcResult {
  totaleLavori: number;
  scontoIvaStimato: number;
  bonusStataleCodice: string;
  bonusStataleApplicato: string;
  bonusStataleHumanVerified: boolean;
  importoBonusStatale: number;
  bandoRegionaleApplicato: string;
  bandoRegionaleHumanVerified: boolean | null;
  importoBandoRegionale: number;
  esborsoImmediatoStimato: number;
  detrazioneFiscaleDecennale: number;
  detrazioneFiscaleAnnua: number;
  incentivesData: QuoteIncentivesData;
}

/** Spesa massima per abitazione su cui si calcola la detrazione. */
const MASSIMALE_SPESA_DETRAZIONE = 96_000;

/** Aliquote della detrazione per l'anno della spesa (legge di bilancio 2026). */
export function aliquoteDetrazione(anno: number): { primaCasa: number; altri: number } {
  return anno <= 2026 ? { primaCasa: 0.5, altri: 0.36 } : { primaCasa: 0.36, altri: 0.3 };
}

/** Prefissi CAP dei capoluoghi con bandi comunali nel catalogo di default. */
const CAP_PREFIX_COMUNE: [string, string][] = [
  ["20", "Milano"],
  ["40", "Bologna"],
  ["00", "Roma"],
  ["10", "Torino"],
  ["80", "Napoli"],
  ["50", "Firenze"],
  ["16", "Genova"],
  ["30", "Venezia"],
];

export function comuneDaCap(cap: string | undefined): string | null {
  const c = (cap ?? "").trim();
  if (!/^\d{5}$/.test(c)) return null;
  return CAP_PREFIX_COMUNE.find(([prefix]) => c.startsWith(prefix))?.[1] ?? null;
}

const fmt = (n: number) => n.toLocaleString("it-IT");

export function calcolaIncentiviPreventivo(input: IncentiveCalcInput): IncentiveCalcResult {
  const tipoImmobile = input.tipoImmobile || "prima_casa";
  const obiettivoLavori = input.obiettivoLavori || "ristrutturazione";
  const fasciaIsee = input.fasciaIsee || "sopra_30k";
  const regione = (input.regione ?? "").trim();
  const cap = (input.cap ?? "").trim();
  const totaleLavori = Math.max(0, Number(input.totaleLavori) || 0);

  // 1. IVA agevolata 10 % sulle abitazioni invece del 22 %.
  const isUfficio = tipoImmobile === "ufficio";
  const ivaPercentuale = isUfficio ? 0.22 : 0.10;
  const scontoIvaStimato = isUfficio ? 0 : Math.round(totaleLavori * 0.12);
  const spesaConIva = Math.round(totaleLavori * (1 + ivaPercentuale));

  // 2. Detrazione statale in 10 anni (vedi l'intestazione).
  const isEfficienza = obiettivoLavori === "efficienza" || obiettivoLavori === "efficienza_energetica";
  const { primaCasa, altri } = aliquoteDetrazione(input.anno ?? new Date().getFullYear());
  // Ristrutturazione e barriere valgono solo per le abitazioni; l'ecobonus per ogni edificio.
  // "Condominio" non dice se è la prima casa: si usa l'aliquota più bassa.
  const percentualeBonusStatale = tipoImmobile === "prima_casa" ? primaCasa : isUfficio && !isEfficienza ? 0 : altri;
  const bonusStataleCodice = isEfficienza ? "ECOBONUS_65" : "BONUS_CASA_50"; // codici storici del catalogo
  const nomeBonus = isEfficienza ? "Ecobonus" : "Bonus ristrutturazione";
  const pct = Math.round(percentualeBonusStatale * 100);
  const bonusStataleApplicato =
    percentualeBonusStatale === 0
      ? `${nomeBonus} — non applicabile: detrazione riservata alle abitazioni`
      : tipoImmobile === "prima_casa"
        ? `${nomeBonus} ${pct}% sulla prima casa del proprietario (Detrazione 10 anni; ${Math.round(altri * 100)}% per inquilini e familiari)`
        : `${nomeBonus} ${pct}% (Detrazione 10 anni)`;
  const importoBonusStatale = Math.min(Math.round(MASSIMALE_SPESA_DETRAZIONE * percentualeBonusStatale), Math.round(spesaConIva * percentualeBonusStatale));

  const bonusStataleRecord = input.catalog.find((inc) => inc.codice === bonusStataleCodice);
  const bonusStataleHumanVerified = bonusStataleRecord?.humanVerified ?? false;

  // 3. Bando regionale o comunale (fondo perduto / contributo)
  let bandoRegionaleApplicato = "Nessun bando regionale a sportello specifico individuato (si applicano i Bonus Statali)";
  let importoBandoRegionale = 0;
  let bandoRegionaleHumanVerified: boolean | null = null;

  const comuneDalCap = comuneDaCap(cap);
  if (regione || comuneDalCap) {
    // Il comune (dal CAP) è più specifico della regione: se c'è un bando comunale
    // vince quello, altrimenti il primo regionale/comunale della regione.
    const aperti = input.catalog.filter((inc) => inc.level !== "statale" && mostrabileAlCliente(inc));
    const matchReg =
      (comuneDalCap ? aperti.find((inc) => inc.level === "comunale" && placeMatches(inc.comune, comuneDalCap)) : undefined) ??
      (regione ? aperti.find((inc) => placeMatches(inc.regione, regione)) : undefined);
    if (matchReg) {
      bandoRegionaleApplicato = `${matchReg.titolo} (${matchReg.tipoAgevolazione === "fondo_perduto" ? "Fondo Perduto" : "Contributo"})`;
      importoBandoRegionale = Number(matchReg.massimaleContributo) || 3000;
      bandoRegionaleHumanVerified = matchReg.humanVerified;
      if (fasciaIsee === "sotto_30k") importoBandoRegionale = Math.round(importoBandoRegionale * 1.25); // maggiorazione sociale ISEE
    }
  }

  // Esborso immediato: la spesa IVA compresa, meno l'eventuale contributo a fondo
  // perduto. Le detrazioni si recuperano in 10 anni di dichiarazione dei redditi
  // e NON vanno sottratte come sconto cassa.
  const esborsoImmediatoStimato = Math.max(0, spesaConIva - importoBandoRegionale);
  const detrazioneFiscaleAnnua = Math.round(importoBonusStatale / 10);

  const incentivesData: QuoteIncentivesData = {
    tipoImmobile,
    obiettivoLavori,
    fasciaIsee,
    regione,
    cap,
    bonusStataleApplicato: `${bonusStataleApplicato} (~€${fmt(importoBonusStatale)})`,
    bonusStataleHumanVerified,
    bandoRegionaleApplicato: importoBandoRegionale > 0 ? `${bandoRegionaleApplicato} (~€${fmt(importoBandoRegionale)})` : bandoRegionaleApplicato,
    bandoRegionaleHumanVerified,
    scontoIvaStimato,
    esborsoImmediatoStimato,
    detrazioneFiscaleDecennale: importoBonusStatale,
    detrazioneFiscaleAnnua,
  };

  return {
    totaleLavori,
    scontoIvaStimato,
    bonusStataleCodice,
    bonusStataleApplicato,
    bonusStataleHumanVerified,
    importoBonusStatale,
    bandoRegionaleApplicato,
    bandoRegionaleHumanVerified,
    importoBandoRegionale,
    esborsoImmediatoStimato,
    detrazioneFiscaleDecennale: importoBonusStatale,
    detrazioneFiscaleAnnua,
    incentivesData,
  };
}

/**
 * WIDGET-1: i preventivi salvati prima del 16/12/2026 possono portare un bando
 * locale mai verificato. Lo toglie e rimette il suo importo nell'esborso; se
 * l'importo non si ricava, l'esborso non si può correggere e si toglie anche quello.
 */
export function senzaBandoNonVerificato(d: QuoteIncentivesData): QuoteIncentivesData {
  const bando = d.bandoRegionaleApplicato;
  if (d.bandoRegionaleHumanVerified === true || !bando || /^Nessun/.test(bando)) return d;
  const { bandoRegionaleApplicato: _bando, contributoRegionaleStimato, ...resto } = d;
  const nelTesto = /\(~€\s*([\d.]+)\)\s*$/.exec(bando)?.[1]?.replace(/\./g, "");
  const importo = Number(contributoRegionaleStimato) || Number(nelTesto) || 0;
  const corretto = (v: number | undefined) => (v === undefined || !importo ? undefined : v + importo);
  return { ...resto, esborsoImmediatoStimato: corretto(d.esborsoImmediatoStimato), costoNettoStimato: corretto(d.costoNettoStimato) };
}

/** Riepilogo testuale per le email (impresa e cliente), come in v1. */
export function riepilogoIncentivi(r: IncentiveCalcResult, opts: { perImpresa: boolean }): string {
  const righe = [
    `• Bonus Statale Compatibile: ${r.bonusStataleApplicato} (~€${fmt(r.importoBonusStatale)}, detrazione IRPEF in 10 quote annuali da ~€${fmt(r.detrazioneFiscaleAnnua)})`,
    ...(r.importoBandoRegionale > 0 ? [`• Bando Regionale/Comunale: ${r.bandoRegionaleApplicato} (~€${fmt(r.importoBandoRegionale)})`] : []),
    ...(r.scontoIvaStimato > 0 ? [`• IVA agevolata 10% invece del 22%: risparmio ~€${fmt(r.scontoIvaStimato)}`] : []),
  ];
  const d = r.incentivesData;
  if (opts.perImpresa) {
    return [
      "🏛️ STIMA PRELIMINARE AGEVOLAZIONI (da confermare in sede di sopralluogo tecnico e fiscale):",
      `• Immobile: ${d.tipoImmobile} | Obiettivo: ${d.obiettivoLavori} | ISEE: ${d.fasciaIsee}`,
      ...righe,
      `👉 ESBORSO IMMEDIATO STIMATO (IVA inclusa; la detrazione si recupera in 10 anni): ~€${fmt(r.esborsoImmediatoStimato)}`,
    ].join("\n");
  }
  return [
    `Immobile: ${d.tipoImmobile} | Obiettivo: ${d.obiettivoLavori}`,
    ...righe,
    `• Esborso immediato stimato (IVA inclusa; la detrazione si recupera in 10 anni): ~€${fmt(r.esborsoImmediatoStimato)}`,
  ].join("\n");
}
