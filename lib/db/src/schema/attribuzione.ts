import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

// FUNNEL-1 (riga 82, docs/FUNNEL-PLAN.md §4): da dove è arrivato chi si iscrive.
// Il browser salva il primo contatto alla prima visita; l'app lo manda una volta
// sola, al primo accesso dopo l'iscrizione. Una riga per utente, mai sovrascritta.
export const attribuzioneIscrizioniTable = pgTable("attribuzione_iscrizioni", {
  userId: text("user_id").primaryKey(),
  /** Percorso della prima pagina vista, senza query string (es. /blog/quanto-costa-ponteggio/). */
  paginaIngresso: text("pagina_ingresso").notNull(),
  /** Solo il nome del sito di provenienza (es. www.google.com), mai l'URL intero. */
  provenienza: text("provenienza"),
  utmSource: text("utm_source"),
  utmMedium: text("utm_medium"),
  utmCampaign: text("utm_campaign"),
  primaVisitaAt: timestamp("prima_visita_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
