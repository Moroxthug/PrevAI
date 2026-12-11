import { pgTable, text, timestamp, uuid, boolean, jsonb, index, uniqueIndex, integer } from "drizzle-orm/pg-core";
import { randomUUID } from "crypto";

// FUNNEL-2 (riga 83, docs/FUNNEL-PLAN.md §2): la richiesta di preventivo di un
// cliente finale da /richiedi-preventivo/. PrevAI ne è titolare; la inoltra a
// max 3 imprese (FUNNEL-3) solo con il consenso registrato qui. Si cancella da
// sola a `elimina_dopo` (90 giorni) o prima, con il link dell'email.

// FUNNEL-7 (riga 88): "aperta" = visibile alle imprese della zona senza i
// contatti; "presa" = una sola impresa l'ha presa e ha i contatti.
export const RICHIESTE_STATI = ["nuova", "aperta", "presa", "senza_imprese"] as const;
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
    /** user_id delle imprese avvisate quando la richiesta si è aperta. */
    inoltrataA: jsonb("inoltrata_a").$type<string[]>().notNull().default([]),
    /** FUNNEL-7: fino a quando la vedono solo le imprese Su misura (null = nessuna esclusiva). */
    prioritaFino: timestamp("priorita_fino", { withTimezone: true }),
    /** FUNNEL-7: chi sta pagando per prenderla, e fino a quando la tiene. */
    riservataDa: text("riservata_da"),
    riservataFino: timestamp("riservata_fino", { withTimezone: true }),
    /** FUNNEL-7: l'unica impresa che l'ha presa e ha i contatti. */
    presaDa: text("presa_da"),
    presaAt: timestamp("presa_at", { withTimezone: true }),
    /** Pagina da cui è partita la richiesta (solo il percorso). */
    paginaOrigine: text("pagina_origine"),
    /** Token del link "cancella la mia richiesta": mai l'id. */
    tokenCancella: text("token_cancella").notNull().$defaultFn(() => randomUUID()),
    eliminaDopo: timestamp("elimina_dopo", { withTimezone: true }).notNull(),
    /** FUNNEL-3: quando abbiamo scritto al cliente che la richiesta è partita. */
    avvisatoAt: timestamp("avvisato_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("richieste_clienti_token_idx").on(t.tokenCancella),
    index("richieste_clienti_zona_idx").on(t.provincia, t.lavoro),
    index("richieste_clienti_scadenza_idx").on(t.eliminaDopo),
    index("richieste_clienti_stato_idx").on(t.stato, t.provincia, t.lavoro),
  ],
);

// FUNNEL-3 (riga 84): l'impresa sceglie se ricevere le richieste, per quali
// mestieri e in quali province. Tabella a parte (non business_profiles) così il
// profilo e i suoi tipi generati restano com'erano.
export const richiesteImpreseTable = pgTable(
  "richieste_imprese",
  {
    userId: text("user_id").primaryKey(),
    attive: boolean("attive").notNull().default(false),
    /** Slug di RICHIESTE_LAVORI. */
    mestieri: jsonb("mestieri").$type<string[]>().notNull().default([]),
    /** Sigle di provincia. */
    province: jsonb("province").$type<string[]>().notNull().default([]),
    /** Ultima richiesta ricevuta: chi ne ha avute meno di recente viene prima (rotazione). */
    ultimaRichiestaAt: timestamp("ultima_richiesta_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => [index("richieste_imprese_attive_idx").on(t.attive)],
);

// FUNNEL-7 (riga 88): i pagamenti da 5 € per prendere una richiesta. Una riga
// per sessione di Stripe (la chiave impedisce di contare due volte lo stesso
// pagamento). Resta anche dopo la cancellazione della richiesta: è un incasso.
export const RICHIESTE_ACQUISTI_ESITI = ["presa", "rimborsata"] as const;

export const richiesteAcquistiTable = pgTable(
  "richieste_acquisti",
  {
    stripeSessionId: text("stripe_session_id").primaryKey(),
    richiestaId: uuid("richiesta_id").notNull(),
    userId: text("user_id").notNull(),
    importoCents: integer("importo_cents").notNull(),
    esito: text("esito", { enum: RICHIESTE_ACQUISTI_ESITI }).notNull(),
    rimborsoId: text("rimborso_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("richieste_acquisti_user_idx").on(t.userId)],
);
