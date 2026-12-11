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

// ── FUNNEL-7 (riga 88): la richiesta si "prende" (scelte del titolare, 2026-12-10) ──
// Tutte le imprese della zona vedono il lavoro senza i contatti del cliente; la
// prima che la prende riceve i contatti e la richiesta si chiude per le altre.
// Inclusa da Capomastro in su; con gli altri piani (e senza piano) costa 5 €.
// Su misura ha 2 ore di esclusiva sulle richieste nuove della sua zona.

/** Prezzo di una richiesta presa, per chi non ce l'ha inclusa nel piano. */
export const RICHIESTA_PREZZO_CENTS = 500;

/** Piani con le richieste incluse (se attivi): Capomastro e Su misura. */
export const PIANI_RICHIESTE_INCLUSE = ["monthly_pro", "monthly_elite"] as const;

/** Piano con l'esclusiva sulle richieste nuove. */
export const PIANO_PRIORITA_RICHIESTE = "monthly_elite";

/** Ore di esclusiva per Su misura. */
export const RICHIESTE_PRIORITA_ORE = 2;

/** Minuti in cui una richiesta resta tenuta per chi sta pagando (la Checkout di Stripe vive 30 minuti). */
export const RICHIESTE_RISERVA_MINUTI = 32;

type PianoImpresa = { subscriptionPlan: string | null; subscriptionStatus: string | null };

/** Quanto costa a questa impresa prendere una richiesta: 0 se inclusa nel piano. */
export function costoRichiestaCents(p: PianoImpresa): number {
  const inclusa = p.subscriptionStatus === "active" && (PIANI_RICHIESTE_INCLUSE as readonly string[]).includes(p.subscriptionPlan ?? "");
  return inclusa ? 0 : RICHIESTA_PREZZO_CENTS;
}

/** Se questa impresa ha l'esclusiva sulle richieste nuove. */
export function haPrioritaRichieste(p: PianoImpresa): boolean {
  return p.subscriptionStatus === "active" && p.subscriptionPlan === PIANO_PRIORITA_RICHIESTE;
}

/** Fine dell'esclusiva: solo se in zona c'è almeno un'impresa Su misura, altrimenti nessuna attesa. */
export function finePriorita(creata: Date, ciSonoPrioritarie: boolean): Date | null {
  return ciSonoPrioritarie ? new Date(creata.getTime() + RICHIESTE_PRIORITA_ORE * 3_600_000) : null;
}

/** Se l'impresa può già prendere la richiesta: esclusiva finita, o è lei ad averla. */
export function puoPrendere(r: { prioritaFino: Date | null }, p: PianoImpresa, ora = new Date()): boolean {
  return !r.prioritaFino || r.prioritaFino.getTime() <= ora.getTime() || haPrioritaRichieste(p);
}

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
  "Acconsento a che PrevAI mostri la mia richiesta (lavoro, zona, tempi e descrizione, senza nome né contatti) alle imprese della mia provincia che fanno questo lavoro, e dia i miei contatti (nome, email e, se l'ho indicato, telefono) solo alla prima impresa che la prende, perché mi contatti per questo preventivo. La richiesta si cancella da sola dopo 90 giorni, o prima con il link nell'email di conferma.";

export const RICHIESTE_AVVISAMI_TESTO =
  "Se oggi nessuna impresa copre la mia zona, tenete la mia richiesta e mostratela alle imprese appena ce n'è una (entro 90 giorni), avvisandomi per email.";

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
