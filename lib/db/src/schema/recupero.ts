import { integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

// FUNNEL-5 (riga 86, docs/FUNNEL-PLAN.md §5): le email di recupero già mandate.
// Una riga per utente, sequenza e passo: la chiave primaria è anche il blocco
// contro i doppi invii (la riga si scrive PRIMA di mandare; se l'invio fallisce
// si toglie e il giro del giorno dopo riprova).
export const recuperoInviiTable = pgTable(
  "recupero_invii",
  {
    userId: text("user_id").notNull(),
    /** "primo_preventivo" | "zona" (src/recupero/sequenze.ts). */
    sequenza: text("sequenza").notNull(),
    /** 1, 2, 3… nell'ordine della sequenza. */
    passo: integer("passo").notNull(),
    inviatoAt: timestamp("inviato_at", { withTimezone: true }).notNull().defaultNow(),
    /** Id del messaggio su Resend, per ritrovarlo. */
    resendId: text("resend_id"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.sequenza, t.passo] })],
);
