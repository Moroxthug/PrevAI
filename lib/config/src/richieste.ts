// FUNNEL-2 (riga 83, docs/FUNNEL-PLAN.md §2): regole comuni a sito e API per le
// richieste di preventivo dei clienti finali. Una copia sola, usata da entrambi.

/** Lavori che un cliente può chiedere: gli slug sono quelli dei mestieri di /preventivi/:settore/. */
export const RICHIESTE_LAVORI = [
  { slug: "ristrutturazione", label: "Ristrutturazione (casa, bagno, cucina)" },
  { slug: "imbianchino", label: "Tinteggiatura e pittura" },
  { slug: "elettricista", label: "Impianto elettrico" },
  { slug: "idraulico", label: "Idraulica e scarichi" },
  { slug: "termoidraulico", label: "Caldaia, riscaldamento, pompa di calore" },
  { slug: "condizionatori", label: "Condizionatori" },
  { slug: "muratore", label: "Opere murarie" },
  { slug: "edilizia", label: "Lavori edili e costruzioni" },
  { slug: "piastrellista", label: "Piastrelle" },
  { slug: "pavimentista", label: "Pavimenti e parquet" },
  { slug: "serramentista", label: "Finestre, porte e infissi" },
  { slug: "tetto", label: "Tetto e coperture" },
  { slug: "carpentiere", label: "Carpenteria" },
  { slug: "falegname", label: "Falegnameria e mobili su misura" },
  { slug: "giardiniere", label: "Giardino e verde" },
  { slug: "geometra", label: "Pratiche e progetto (geometra)" },
] as const;

export type RichiestaLavoro = (typeof RICHIESTE_LAVORI)[number]["slug"];

export function isRichiestaLavoro(v: unknown): v is RichiestaLavoro {
  return typeof v === "string" && RICHIESTE_LAVORI.some((l) => l.slug === v);
}

export const RICHIESTE_TEMPI = [
  { id: "subito", label: "Il prima possibile" },
  { id: "1-3-mesi", label: "Entro 1–3 mesi" },
  { id: "oltre", label: "Tra più di 3 mesi" },
  { id: "valuto", label: "Sto solo valutando i costi" },
] as const;

export type RichiestaTempi = (typeof RICHIESTE_TEMPI)[number]["id"];

/** Quante imprese ricevono al massimo una richiesta (scelta del titolare, 2026-12-10). */
export const RICHIESTE_MAX_IMPRESE = 3;

/** Dopo quanti giorni una richiesta si cancella da sola. */
export const RICHIESTE_CONSERVAZIONE_GIORNI = 90;

/**
 * Versione del testo del consenso mostrato al cliente: si salva con ogni
 * richiesta. "bozza" finché il titolare non approva il testo (decisione D27):
 * con una bozza l'API non accetta richieste vere (vedi `richiesteAperte`).
 */
export const RICHIESTE_CONSENSO_VERSIONE = "2026-12-10-bozza";

/** Il testo esatto accanto alla casella del consenso. */
export const RICHIESTE_CONSENSO_TESTO =
  "Acconsento a che PrevAI invii la mia richiesta e i miei contatti a un massimo di 3 imprese della mia provincia che fanno questo lavoro, perché mi contattino per il preventivo. La richiesta si cancella da sola dopo 90 giorni, o prima con il link nell'email di conferma.";

export const RICHIESTE_AVVISAMI_TESTO =
  "Se oggi nessuna impresa copre la mia zona, avvisatemi per email quando ce n'è una (entro i 90 giorni).";

export function scadenzaRichiesta(creata: Date): Date {
  return new Date(creata.getTime() + RICHIESTE_CONSERVAZIONE_GIORNI * 86_400_000);
}

/**
 * Le richieste si accettano solo con l'interruttore acceso **e** un testo di
 * consenso approvato: un testo in bozza tiene chiuso il servizio anche se
 * qualcuno accende la variabile in produzione.
 */
export function richiesteAperte(env: { RICHIESTE_CLIENTI_ATTIVE?: string; NODE_ENV?: string }): boolean {
  if (env.RICHIESTE_CLIENTI_ATTIVE !== "true") return false;
  const bozza = RICHIESTE_CONSENSO_VERSIONE.endsWith("-bozza");
  return !bozza || env.NODE_ENV !== "production";
}

// ── FUNNEL-4 (riga 85): conteggi pubblici per provincia e mestiere ──────────

/** Sotto questa soglia una cella non si mostra: niente numeri piccoli che dicono chi ha chiesto (D29). */
export const RICHIESTE_CONTEGGI_MINIMO = 5;

export type CellaConteggio = { provincia: string; lavoro: string; richieste: number };

/** Tiene solo le celle da RICHIESTE_CONTEGGI_MINIMO in su, ordinate dalla più grande. */
export function celleVisibili(celle: CellaConteggio[], minimo = RICHIESTE_CONTEGGI_MINIMO): CellaConteggio[] {
  return celle
    .filter((c) => c.richieste >= minimo && isRichiestaLavoro(c.lavoro))
    .sort((a, b) => b.richieste - a.richieste || a.provincia.localeCompare(b.provincia) || a.lavoro.localeCompare(b.lavoro));
}

/**
 * I conteggi si pubblicano solo con l'interruttore acceso (D29: decisione del
 * titolare) e con il servizio aperto: senza richieste vere non c'è niente da contare.
 */
export function conteggiPubblici(env: { RICHIESTE_CONTEGGI_PUBBLICI?: string; RICHIESTE_CLIENTI_ATTIVE?: string; NODE_ENV?: string }): boolean {
  return env.RICHIESTE_CONTEGGI_PUBBLICI === "true" && richiesteAperte(env);
}
