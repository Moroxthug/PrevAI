// FUNNEL-5 (riga 86, docs/FUNNEL-PLAN.md §5): le email di recupero automatiche.
//
// Due sequenze, entrambe solo per chi si iscrive da RECUPERO_DAL in poi (gli
// iscritti di prima hanno già avuto la campagna di rilancio del 30/11):
//  • primo_preventivo — iscritto senza nessun preventivo: 3 email in 10 giorni
//    (giorno 1, 4, 10 dall'iscrizione). Si ferma da sola al primo preventivo.
//  • zona — in prova senza mestieri e zona per le richieste dei clienti: una
//    email al giorno 2 della prova. Spenta finché il servizio delle richieste
//    è chiuso (D27): senza servizio non ha niente da offrire.
//
// Qui solo le regole, senza database: quale passo tocca a un utente oggi.

export const RECUPERO_DAL = new Date("2026-12-11T00:00:00Z");

export type SequenzaId = "primo_preventivo" | "zona";

export type Sequenza = {
  /** Giorno (dall'inizio della sequenza) da cui ogni passo può partire. */
  passi: readonly { passo: number; giorno: number }[];
  /** Oltre questo giorno la sequenza non manda più niente: una email in ritardo di settimane non serve. */
  finestraGiorni: number;
};

export const SEQUENZE: Record<SequenzaId, Sequenza> = {
  primo_preventivo: {
    passi: [
      { passo: 1, giorno: 1 },
      { passo: 2, giorno: 4 },
      { passo: 3, giorno: 10 },
    ],
    finestraGiorni: 14,
  },
  zona: {
    passi: [{ passo: 1, giorno: 2 }],
    finestraGiorni: 7,
  },
};

/** Fra due email della stessa sequenza passano almeno 2 giorni, anche se un giro del cron è saltato. */
export const RECUPERO_PAUSA_GIORNI = 2;

const GIORNO_MS = 24 * 60 * 60 * 1000;

export type InvioFatto = { passo: number; inviatoAt: Date };

/**
 * Il passo da mandare oggi, o null. Se il cron ha saltato dei giorni, manda il
 * passo dovuto più avanti (mai due email insieme e mai un passo già superato).
 */
export function passoDovuto(seq: Sequenza, inizio: Date, inviati: readonly InvioFatto[], now: Date): number | null {
  const giorni = Math.floor((now.getTime() - inizio.getTime()) / GIORNO_MS);
  if (giorni < 0 || giorni > seq.finestraGiorni) return null;
  const ultimo = inviati.reduce<InvioFatto | null>((a, b) => (!a || b.passo > a.passo ? b : a), null);
  if (ultimo && now.getTime() - ultimo.inviatoAt.getTime() < RECUPERO_PAUSA_GIORNI * GIORNO_MS) return null;
  const dovuti = seq.passi.filter((p) => p.giorno <= giorni && p.passo > (ultimo?.passo ?? 0));
  return dovuti.length ? dovuti[dovuti.length - 1]!.passo : null;
}
