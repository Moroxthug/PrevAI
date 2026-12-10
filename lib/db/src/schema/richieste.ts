import { pgTable, text, timestamp, uuid, boolean, jsonb, index, uniqueIndex } from "drizzle-orm/pg-core";
import { randomUUID } from "crypto";

// FUNNEL-2 (riga 83, docs/FUNNEL-PLAN.md §2): la richiesta di preventivo di un
// cliente finale da /richiedi-preventivo/. PrevAI ne è titolare; la inoltra a
// max 3 imprese (FUNNEL-3) solo con il consenso registrato qui. Si cancella da
// sola a `elimina_dopo` (90 giorni) o prima, con il link dell'email.

export const RICHIESTE_STATI = ["nuova", "inoltrata", "senza_imprese"] as const;
export type RichiestaStato = (typeof RICHIESTE_STATI)[number];

export const richiesteClientiTable = pgTable(
  "richieste_clienti",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    lavoro: text("lavoro").notNull(),
    provincia: text("provincia").notNull(),
    cap: text("cap"),
    descrizione: text("descrizione").notNull(),
    tempi: text("tempi").notNull(),
    nome: text("nome").notNull(),
    email: text("email").notNull(),
    telefono: text("telefono"),
    consensoInoltro: boolean("consenso_inoltro").notNull(),
    consensoVersione: text("consenso_versione").notNull(),
    consensoAt: timestamp("consenso_at", { withTimezone: true }).notNull().defaultNow(),
    avvisami: boolean("avvisami").notNull().default(false),
    stato: text("stato", { enum: RICHIESTE_STATI }).notNull().default("nuova"),
    /** user_id delle imprese a cui è andata (FUNNEL-3). */
    inoltrataA: jsonb("inoltrata_a").$type<string[]>().notNull().default([]),
    /** Pagina da cui è partita la richiesta (solo il percorso). */
    paginaOrigine: text("pagina_origine"),
    /** Token del link "cancella la mia richiesta": mai l'id. */
    tokenCancella: text("token_cancella").notNull().$defaultFn(() => randomUUID()),
    eliminaDopo: timestamp("elimina_dopo", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("richieste_clienti_token_idx").on(t.tokenCancella),
    index("richieste_clienti_zona_idx").on(t.provincia, t.lavoro),
    index("richieste_clienti_scadenza_idx").on(t.eliminaDopo),
  ],
);
