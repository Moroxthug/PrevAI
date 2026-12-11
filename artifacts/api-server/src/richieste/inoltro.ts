// FUNNEL-7 (riga 88): la richiesta del cliente si apre alle imprese della zona
// (senza i contatti) e la prima che la prende la riceve, da sola.
//   · apriRichiesta     — subito dopo l'invio (o dal cron, con "avvisatemi")
//   · prendiGratis      — Capomastro e Su misura: inclusa nel piano
//   · riservaPerPagare  — gli altri: la teniamo 32 minuti mentre pagano 5 €
//   · consegnaRichiesta — chi l'ha presa diventa l'unico ad avere i contatti
//
// Gira solo su richieste salvate, e le richieste si salvano solo con il servizio
// aperto (D27, `richiesteAperte`): finché è chiuso questo codice non parte mai.
import { db, businessProfilesTable, leadEventsTable, leadsTable, richiesteClientiTable, richiesteImpreseTable } from "@workspace/db";
import { MARKET, RICHIESTE_LAVORI, RICHIESTE_RISERVA_MINUTI, RICHIESTE_TEMPI, costoRichiestaCents, finePriorita, haPrioritaRichieste, provinceName } from "@workspace/config";
import { and, eq, isNull, sql } from "drizzle-orm";
import { logger } from "../lib/logger.js";
import { createNotification } from "../lib/notifications.js";
import { sendRichiestaClienteEmail, sendRichiestaDisponibileEmail, sendRichiestaImpresaEmail } from "../lib/email.js";
import { impreseInZona, impresePrioritarie, type Candidata } from "./abbinamento.js";

export type Richiesta = typeof richiesteClientiTable.$inferSelect;

export const etichettaLavoro = (slug: string) => RICHIESTE_LAVORI.find((l) => l.slug === slug)?.label ?? slug;
export const etichettaTempi = (id: string) => RICHIESTE_TEMPI.find((t) => t.id === id)?.label ?? id;
export const zonaRichiesta = (r: Pick<Richiesta, "provincia" | "cap">) => `${provinceName(r.provincia)}${r.cap ? `, CAP ${r.cap}` : ""}`;

export function cancellaUrl(r: Pick<Richiesta, "tokenCancella">): string {
  return `${MARKET.siteUrl}/richiedi-preventivo/cancella/?t=${encodeURIComponent(r.tokenCancella)}`;
}

/** Il testo che l'impresa trova nelle note del lead. */
export function noteLead(r: Pick<Richiesta, "lavoro" | "provincia" | "cap" | "tempi" | "descrizione">): string {
  const zona = `${provinceName(r.provincia)} (${r.provincia})${r.cap ? `, CAP ${r.cap}` : ""}`;
  return [
    `Richiesta da ${MARKET.domain}: ${etichettaLavoro(r.lavoro)}`,
    `Zona: ${zona}`,
    `Quando: ${etichettaTempi(r.tempi)}`,
    "",
    r.descrizione,
    "",
    `Hai preso tu questa richiesta: nessun'altra impresa ha i contatti del cliente. Il cliente ha dato il consenso a essere contattato per questo lavoro: non usare i suoi dati per altro.`,
  ].join("\n");
}

async function candidate(r: Pick<Richiesta, "lavoro" | "provincia">): Promise<Candidata[]> {
  return db
    .select({
      userId: richiesteImpreseTable.userId,
      attive: richiesteImpreseTable.attive,
      mestieri: richiesteImpreseTable.mestieri,
      province: richiesteImpreseTable.province,
      ultimaRichiestaAt: richiesteImpreseTable.ultimaRichiestaAt,
      subscriptionPlan: businessProfilesTable.subscriptionPlan,
      subscriptionStatus: businessProfilesTable.subscriptionStatus,
      email: businessProfilesTable.email,
    })
    .from(richiesteImpreseTable)
    .innerJoin(businessProfilesTable, eq(businessProfilesTable.userId, richiesteImpreseTable.userId))
    .where(
      and(
        eq(richiesteImpreseTable.attive, true),
        sql`${richiesteImpreseTable.mestieri} @> ${JSON.stringify([r.lavoro])}::jsonb`,
        sql`${richiesteImpreseTable.province} @> ${JSON.stringify([r.provincia])}::jsonb`,
      ),
    );
}

/** Se questa impresa vede la richiesta: è in zona con l'interruttore acceso e non è il cliente stesso. */
export async function impresaVedeRichiesta(r: Richiesta, userId: string): Promise<Candidata | null> {
  return impreseInZona(await candidate(r), r).find((c) => c.userId === userId) ?? null;
}

export type EsitoApertura = { aperta: boolean; imprese: number; prioritarie: number };

/**
 * Apre una richiesta "nuova" (subito dopo l'invio) o "senza_imprese" con
 * avvisami (dal cron). La riga si prende con un update condizionato, così due
 * giri paralleli non la aprono due volte.
 */
export async function apriRichiesta(id: string, opts: { daCron?: boolean; ora?: Date } = {}): Promise<EsitoApertura> {
  const ora = opts.ora ?? new Date();
  const [r] = await db.select().from(richiesteClientiTable).where(eq(richiesteClientiTable.id, id));
  if (!r || (r.stato !== "nuova" && r.stato !== "senza_imprese")) return { aperta: false, imprese: 0, prioritarie: 0 };

  const imprese = impreseInZona(await candidate(r), r);
  if (imprese.length === 0) {
    if (r.stato === "nuova") {
      await db.update(richiesteClientiTable).set({ stato: "senza_imprese" }).where(and(eq(richiesteClientiTable.id, id), eq(richiesteClientiTable.stato, "nuova")));
      await sendRichiestaClienteEmail({ tipo: "in_attesa", email: r.email, nome: r.nome, lavoro: etichettaLavoro(r.lavoro), provincia: provinceName(r.provincia), cancellaUrl: cancellaUrl(r), eliminaDopo: r.eliminaDopo, avvisami: r.avvisami }).catch((err) =>
        logger.error({ err }, "richieste: email al cliente (in attesa) non partita"),
      );
    }
    return { aperta: false, imprese: 0, prioritarie: 0 };
  }

  const prioritarie = impresePrioritarie(imprese);
  const fino = finePriorita(ora, prioritarie.length > 0);
  const [presa] = await db
    .update(richiesteClientiTable)
    .set({ stato: "aperta", prioritaFino: fino, inoltrataA: imprese.map((c) => c.userId), avvisatoAt: ora })
    .where(and(eq(richiesteClientiTable.id, id), eq(richiesteClientiTable.stato, r.stato)))
    .returning({ id: richiesteClientiTable.id });
  if (!presa) return { aperta: false, imprese: 0, prioritarie: 0 };

  const lavoro = etichettaLavoro(r.lavoro);
  for (const c of imprese) {
    const esclusiva = fino && haPrioritaRichieste(c) ? fino : null;
    const dalle = fino && !haPrioritaRichieste(c) ? fino : null;
    try {
      await createNotification({
        userId: c.userId,
        type: "lead_new",
        title: `Nuova richiesta nella tua zona: ${lavoro}`,
        body: `${zonaRichiesta(r)}. ${etichettaTempi(r.tempi)}.${esclusiva ? " In esclusiva per te per 2 ore." : dalle ? " Prima tocca alle imprese Su misura." : ""}`,
        link: "/dashboard/richieste",
        entityType: "richiesta",
        entityId: r.id,
      });
      if (c.email) {
        await sendRichiestaDisponibileEmail({ toEmail: c.email, lavoro, zona: zonaRichiesta(r), tempi: etichettaTempi(r.tempi), descrizione: r.descrizione, costoCents: costoRichiestaCents(c), esclusivaFino: esclusiva, dalle });
      }
    } catch (err) {
      logger.error({ err, userId: c.userId, richiesta: id }, "richieste: avviso all'impresa non partito");
    }
  }

  await sendRichiestaClienteEmail({
    tipo: opts.daCron ? "trovate" : "aperta",
    email: r.email,
    nome: r.nome,
    lavoro,
    provincia: provinceName(r.provincia),
    cancellaUrl: cancellaUrl(r),
    eliminaDopo: r.eliminaDopo,
    avvisami: r.avvisami,
  }).catch((err) => logger.error({ err }, "richieste: email al cliente non partita"));

  return { aperta: true, imprese: imprese.length, prioritarie: prioritarie.length };
}

/** Condizioni comuni: aperta, esclusiva finita (o impresa prioritaria), non tenuta da un'altra impresa che sta pagando. */
function prendibile(id: string, userId: string, prioritaria: boolean) {
  return and(
    eq(richiesteClientiTable.id, id),
    eq(richiesteClientiTable.stato, "aperta"),
    prioritaria ? sql`true` : sql`(${richiesteClientiTable.prioritaFino} is null or ${richiesteClientiTable.prioritaFino} <= now())`,
    sql`(${richiesteClientiTable.riservataFino} is null or ${richiesteClientiTable.riservataFino} < now() or ${richiesteClientiTable.riservataDa} = ${userId})`,
  );
}

/** Prende la richiesta per un'impresa (inclusa nel piano, o dopo il pagamento). Atomico: vince la prima. */
export async function segnaPresa(id: string, userId: string, prioritaria: boolean, opts: { pagata?: boolean } = {}): Promise<boolean> {
  const cond = opts.pagata
    ? // Pagamento completato: vale anche se la riserva è scaduta, purché nessun altro l'abbia presa o tenuta.
      and(
        eq(richiesteClientiTable.id, id),
        eq(richiesteClientiTable.stato, "aperta"),
        sql`(${richiesteClientiTable.riservataDa} = ${userId} or ${richiesteClientiTable.riservataFino} is null or ${richiesteClientiTable.riservataFino} < now())`,
      )
    : prendibile(id, userId, prioritaria);
  const righe = await db
    .update(richiesteClientiTable)
    .set({ stato: "presa", presaDa: userId, presaAt: new Date(), riservataDa: null, riservataFino: null })
    .where(cond)
    .returning({ id: richiesteClientiTable.id });
  return righe.length > 0;
}

/** Tiene la richiesta per chi sta pagando. Atomico: se un'altra impresa la tiene o l'ha presa, niente. */
export async function riservaPerPagare(id: string, userId: string, prioritaria: boolean): Promise<Date | null> {
  const fino = new Date(Date.now() + RICHIESTE_RISERVA_MINUTI * 60_000);
  const righe = await db
    .update(richiesteClientiTable)
    .set({ riservataDa: userId, riservataFino: fino })
    .where(prendibile(id, userId, prioritaria))
    .returning({ id: richiesteClientiTable.id });
  return righe.length > 0 ? fino : null;
}

/** Libera la richiesta se la Checkout di Stripe non è partita. */
export async function liberaRiserva(id: string, userId: string): Promise<void> {
  await db
    .update(richiesteClientiTable)
    .set({ riservataDa: null, riservataFino: null })
    .where(and(eq(richiesteClientiTable.id, id), eq(richiesteClientiTable.riservataDa, userId), eq(richiesteClientiTable.stato, "aperta")));
}

/** Dopo `segnaPresa`: il lead con i contatti all'impresa, le email a impresa e cliente. */
export async function consegnaRichiesta(id: string, userId: string): Promise<string | null> {
  const [r] = await db.select().from(richiesteClientiTable).where(and(eq(richiesteClientiTable.id, id), eq(richiesteClientiTable.presaDa, userId)));
  if (!r) return null;
  const [profilo] = await db
    .select({ companyName: businessProfilesTable.companyName, email: businessProfilesTable.email, phone: businessProfilesTable.phone })
    .from(businessProfilesTable)
    .where(eq(businessProfilesTable.userId, userId));

  const [lead] = await db
    .insert(leadsTable)
    .values({
      userId,
      name: r.nome,
      email: r.email,
      phone: r.telefono,
      preferredChannel: "email",
      source: "richiesta_prevai",
      status: "new",
      consentSource: "richiesta_prevai",
      consentAt: r.consensoAt,
      // Niente follow-up automatici: il consenso copre il contatto per questo lavoro.
      nextFollowUpAt: null,
      notes: noteLead(r),
    })
    .returning({ id: leadsTable.id });
  await db.insert(leadEventsTable).values([
    { leadId: lead!.id, userId, type: "created", payload: { source: "richiesta_prevai", lavoro: r.lavoro, provincia: r.provincia } },
    { leadId: lead!.id, userId, type: "consent_recorded", payload: { consentSource: "richiesta_prevai", consensoVersione: r.consensoVersione } },
  ]);
  await db.update(richiesteImpreseTable).set({ ultimaRichiestaAt: new Date() }).where(eq(richiesteImpreseTable.userId, userId));

  const lavoro = etichettaLavoro(r.lavoro);
  await createNotification({
    userId,
    type: "lead_new",
    title: `Richiesta presa: ${lavoro}`,
    body: `${r.nome}, ${zonaRichiesta(r)}. Chiamalo presto.`,
    link: "/dashboard/leads",
    entityType: "lead",
    entityId: lead!.id,
  }).catch((err) => logger.error({ err }, "richieste: notifica richiesta presa non partita"));
  if (profilo?.email) {
    await sendRichiestaImpresaEmail({ toEmail: profilo.email, nomeCliente: r.nome, emailCliente: r.email, telefonoCliente: r.telefono, lavoro, zona: zonaRichiesta(r), tempi: etichettaTempi(r.tempi), descrizione: r.descrizione }).catch((err) =>
      logger.error({ err, userId }, "richieste: email all'impresa non partita"),
    );
  }
  await sendRichiestaClienteEmail({
    tipo: "presa",
    email: r.email,
    nome: r.nome,
    lavoro,
    provincia: provinceName(r.provincia),
    cancellaUrl: cancellaUrl(r),
    eliminaDopo: r.eliminaDopo,
    avvisami: r.avvisami,
    impresa: { nome: profilo?.companyName || "Impresa", telefono: profilo?.phone ?? null, email: profilo?.email ?? null },
  }).catch((err) => logger.error({ err }, "richieste: email al cliente (presa) non partita"));
  return lead!.id;
}

/** Cron: le richieste rimaste senza imprese con "avvisatemi" riprovano ogni giorno, finché non scadono. */
export async function riprovaRichiesteInAttesa(): Promise<{ riprovate: number; inoltrate: number }> {
  const inAttesa = await db
    .select({ id: richiesteClientiTable.id })
    .from(richiesteClientiTable)
    .where(and(eq(richiesteClientiTable.stato, "senza_imprese"), eq(richiesteClientiTable.avvisami, true), isNull(richiesteClientiTable.avvisatoAt)))
    .limit(200);
  let inoltrate = 0;
  for (const { id } of inAttesa) {
    const e = await apriRichiesta(id, { daCron: true });
    if (e.aperta) inoltrate++;
  }
  return { riprovate: inAttesa.length, inoltrate };
}
