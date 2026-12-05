// STRUMENTI-1: i calcoli dei calcolatori gratuiti di /strumenti/. Funzioni
// pure, senza React: le pagine le chiamano a ogni modifica e i test le
// controllano sugli stessi esempi delle guide del blog (le cifre devono
// tornare con quelle degli articoli collegati).

/** Arrotonda a 2 decimali senza gli errori di 0,1 + 0,2. */
export function arrotonda(n: number, decimali = 2): number {
  const f = 10 ** decimali;
  return Math.round((n + Number.EPSILON) * f) / f;
}

/** Numero valido e non negativo, altrimenti 0 (campi vuoti o a metà digitazione). */
export function num(v: string | number | undefined | null): number {
  if (v === undefined || v === null) return 0;
  const n = typeof v === "number" ? v : Number(String(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// ─── Pittura ────────────────────────────────────────────────────────────────

export interface Stanza {
  lunghezza: number;
  larghezza: number;
  altezza: number;
}

export interface Apertura {
  larghezza: number;
  altezza: number;
  quantita: number;
}

/** Regola per porte e finestre: tutte detratte, solo quelle oltre 4 mq ("vuoto per pieno"), nessuna. */
export type RegolaAperture = "tutte" | "oltre4" | "nessuna";

export interface InputPittura {
  stanze: Stanza[];
  soffitto: boolean;
  aperture: Apertura[];
  regola: RegolaAperture;
  mani: number;
  /** mq per litro per mano, dalla scheda tecnica */
  resa: number;
  /** litri di un secchio */
  secchio: number;
  /** margine di prodotto per assorbimento e ritocchi, in % */
  scorta: number;
  /** prezzo al mq (opzionale, 0 = nessuna stima) */
  prezzoMq: number;
}

export interface RisultatoPittura {
  pareti: number;
  soffitti: number;
  apertureDetratte: number;
  mq: number;
  litri: number;
  litriConScorta: number;
  secchi: number;
  importo: number;
}

export function calcolaPittura(i: InputPittura): RisultatoPittura {
  let pareti = 0;
  let soffitti = 0;
  for (const s of i.stanze) {
    pareti += 2 * (s.lunghezza + s.larghezza) * s.altezza;
    if (i.soffitto) soffitti += s.lunghezza * s.larghezza;
  }
  let apertureDetratte = 0;
  if (i.regola !== "nessuna") {
    for (const a of i.aperture) {
      const area = a.larghezza * a.altezza;
      if (i.regola === "tutte" || area > 4) apertureDetratte += area * Math.max(0, Math.floor(a.quantita));
    }
  }
  const mq = Math.max(0, pareti + soffitti - apertureDetratte);
  const litri = i.resa > 0 ? (mq * i.mani) / i.resa : 0;
  const litriConScorta = litri * (1 + i.scorta / 100);
  const secchi = i.secchio > 0 ? Math.ceil(arrotonda(litriConScorta / i.secchio, 6)) : 0;
  return {
    pareti: arrotonda(pareti),
    soffitti: arrotonda(soffitti),
    apertureDetratte: arrotonda(apertureDetratte),
    mq: arrotonda(mq),
    litri: arrotonda(litri, 1),
    litriConScorta: arrotonda(litriConScorta, 1),
    secchi,
    importo: arrotonda(mq * i.prezzoMq),
  };
}

// ─── Piastrelle ─────────────────────────────────────────────────────────────

export interface InputPiastrelle {
  mq: number;
  /** sfrido in % */
  sfrido: number;
  /** mq contenuti in una scatola */
  mqScatola: number;
  /** una scatola in più dello stesso lotto */
  scorta: boolean;
  /** consumo di colla in kg/mq (0 = non calcolare) */
  collaKgMq: number;
  /** kg di un sacco di colla */
  sacco: number;
  /** prezzo della piastrella al mq (0 = nessuna stima) */
  prezzoMq: number;
}

export interface RisultatoPiastrelle {
  mqConSfrido: number;
  scatole: number;
  mqAcquistati: number;
  collaKg: number;
  sacchiColla: number;
  costoMateriale: number;
}

export function calcolaPiastrelle(i: InputPiastrelle): RisultatoPiastrelle {
  const mqConSfrido = i.mq * (1 + i.sfrido / 100);
  const base = i.mqScatola > 0 ? Math.ceil(arrotonda(mqConSfrido / i.mqScatola, 6)) : 0;
  const scatole = base > 0 && i.scorta ? base + 1 : base;
  const mqAcquistati = scatole * i.mqScatola;
  const collaKg = i.mq * i.collaKgMq;
  const sacchiColla = i.sacco > 0 && collaKg > 0 ? Math.ceil(arrotonda(collaKg / i.sacco, 6)) : 0;
  return {
    mqConSfrido: arrotonda(mqConSfrido),
    scatole,
    mqAcquistati: arrotonda(mqAcquistati),
    collaKg: arrotonda(collaKg, 1),
    sacchiColla,
    costoMateriale: arrotonda(mqAcquistati * i.prezzoMq),
  };
}

// ─── IVA lavori edili ───────────────────────────────────────────────────────

export type TipoIntervento =
  | "manutenzione"
  | "ristrutturazione"
  | "primaCasa"
  | "barriere"
  | "nonAbitativo"
  | "reverseCharge"
  | "forfettario";

export interface InputIva {
  tipo: TipoIntervento;
  /** imponibile complessivo dell'intervento, IVA esclusa */
  imponibile: number;
  /** valore dei beni significativi compreso nell'imponibile (solo manutenzione) */
  beniSignificativi: number;
}

export interface QuotaIva {
  aliquota: number;
  base: number;
  iva: number;
}

export interface RisultatoIva {
  quote: QuotaIva[];
  iva: number;
  totale: number;
  /** parte dei beni significativi che va al 22% */
  eccedenzaBeni: number;
  /** dicitura da riportare in fattura, se serve */
  dicitura: string | null;
}

export function calcolaIva(i: InputIva): RisultatoIva {
  const T = i.imponibile;
  const quote: QuotaIva[] = [];
  let eccedenzaBeni = 0;
  let dicitura: string | null = null;
  const q = (aliquota: number, base: number) => {
    if (base > 0) quote.push({ aliquota, base: arrotonda(base), iva: arrotonda((base * aliquota) / 100) });
  };
  switch (i.tipo) {
    case "manutenzione": {
      // D.M. 29/12/1999 e L. 488/1999: il 10% copre i beni significativi solo
      // fino alla differenza tra il totale e il loro valore; il resto va al 22%.
      const B = Math.min(i.beniSignificativi, T);
      eccedenzaBeni = Math.max(0, B - (T - B));
      q(10, T - eccedenzaBeni);
      q(22, eccedenzaBeni);
      break;
    }
    case "ristrutturazione":
      q(10, T);
      break;
    case "primaCasa":
    case "barriere":
      q(4, T);
      break;
    case "nonAbitativo":
      q(22, T);
      break;
    case "reverseCharge":
      dicitura = "Inversione contabile – art. 17, c. 6, lett. a), D.P.R. 633/1972";
      break;
    case "forfettario":
      dicitura = "Operazione senza applicazione dell'IVA ai sensi dell'art. 1, commi 54–89, L. 190/2014 (regime forfettario)";
      break;
  }
  const iva = arrotonda(quote.reduce((s, x) => s + x.iva, 0));
  return { quote, iva, totale: arrotonda(T + iva), eccedenzaBeni: arrotonda(eccedenzaBeni), dicitura };
}

// ─── Ricarico e margine ─────────────────────────────────────────────────────

export type ModoPrezzo = "ricarico" | "margine" | "prezzo";

export interface InputRicarico {
  costo: number;
  modo: ModoPrezzo;
  /** % di ricarico, % di margine o prezzo di vendita, secondo il modo */
  valore: number;
}

export interface RisultatoRicarico {
  prezzo: number;
  utile: number;
  ricarico: number;
  margine: number;
  /** margine impossibile (≥ 100%) */
  valido: boolean;
}

export function calcolaRicarico(i: InputRicarico): RisultatoRicarico {
  const c = i.costo;
  let prezzo = 0;
  let valido = true;
  if (i.modo === "ricarico") prezzo = c * (1 + i.valore / 100);
  else if (i.modo === "margine") {
    if (i.valore >= 100) valido = false;
    else prezzo = c / (1 - i.valore / 100);
  } else prezzo = i.valore;
  const utile = prezzo - c;
  return {
    prezzo: arrotonda(prezzo),
    utile: arrotonda(utile),
    ricarico: c > 0 ? arrotonda((utile / c) * 100, 1) : 0,
    margine: prezzo > 0 ? arrotonda((utile / prezzo) * 100, 1) : 0,
    valido,
  };
}

// ─── Massetto ───────────────────────────────────────────────────────────────

export interface InputMassetto {
  mq: number;
  spessoreCm: number;
  /** kg di prodotto per mq per cm di spessore, dalla scheda tecnica */
  consumo: number;
  /** kg di un sacco */
  sacco: number;
  /** prezzo posato al mq (0 = nessuna stima) */
  prezzoMq: number;
}

export interface RisultatoMassetto {
  volumeM3: number;
  kg: number;
  sacchi: number;
  importo: number;
  /** settimane indicative di asciugatura per un sabbia-cemento tradizionale (≈1 per cm) */
  settimaneAsciugatura: number;
}

export function calcolaMassetto(i: InputMassetto): RisultatoMassetto {
  const volumeM3 = i.mq * (i.spessoreCm / 100);
  const kg = i.mq * i.spessoreCm * i.consumo;
  const sacchi = i.sacco > 0 && kg > 0 ? Math.ceil(arrotonda(kg / i.sacco, 6)) : 0;
  return {
    volumeM3: arrotonda(volumeM3, 2),
    kg: arrotonda(kg, 0),
    sacchi,
    importo: arrotonda(i.mq * i.prezzoMq),
    settimaneAsciugatura: Math.ceil(i.spessoreCm),
  };
}

/** Formato italiano: 1.234,56 */
export function fmt(n: number, decimali = 2): string {
  // A mano invece di toLocaleString("it-IT"): Intl in italiano non mette il
  // punto delle migliaia sui numeri di 4 cifre ("2000,00"), le guide sì ("2.000,00").
  const [intero, dec] = Math.abs(n).toFixed(decimali).split(".");
  const conPunti = intero.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${n < 0 && Number(n.toFixed(decimali)) !== 0 ? "−" : ""}${conPunti}${dec ? `,${dec}` : ""}`;
}

export function fmtEuro(n: number): string {
  return `${fmt(n, 2)} €`;
}
