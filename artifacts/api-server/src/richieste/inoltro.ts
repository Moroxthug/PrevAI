// FUNNEL-3 (riga 84): la richiesta del cliente diventa un lead nei Contatti di
// max 3 imprese (scelte da abbinamento.ts), con email all'impresa e al cliente.
//
// Gira solo su richieste salvate, e le richieste si salvano solo con il servizio
// aperto (D27, `richiesteAperte`): finché è chiuso questo codice non parte mai.
import { db, businessProfilesTable, leadEventsTable, leadsTable, richiesteClientiTable, richiesteImpreseTable } from "@workspace/db";
import { MARKET, RICHIESTE_LAVORI, RICHIESTE_TEMPI, provinceName } from "@workspace/config";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { logger } from "../lib/logger.js";
import { createNotification } from "../lib/notifications.js";
import { sendRichiestaClienteEmail, sendRichiestaImpresaEmail } from "../lib/email.js";
import { scegliImprese, type Candidata } from "./abbinamento.js";

type Richiesta = typeof richiesteClientiTable.$inferSelect;

export const etichettaLavoro = (slug: string) => RICHIESTE_LAVORI.find((l) => l.slug === slug)?.label ?? slug;
export const etichettaTempi = (id: string) => RICHIESTE_TEMPI.find((t) => t.id === id)?.label ?? id;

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
    `La stessa richiesta è andata a non più di 3 imprese. Il cliente ha dato il consenso a essere contattato per questo lavoro: non usare i suoi dati per altro.`,
  ].join("\n");
}

async function candidate(r: Richiesta): Promise<Candidata[]> {
  const righe = await db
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
  return righe;
}

export type EsitoInoltro = { inoltrata: number; impresa: string[] };

/**
 * Inoltra una richiesta "nuova" (subito dopo l'invio) o "senza_imprese" con
 * avvisami (dal cron). La riga si prende con un update condizionato, così due
 * giri paralleli non la inoltrano due volte.
 */
export async function inoltraRichiesta(id: string, opts: { daCron?: boolean } = {}): Promise<EsitoInoltro> {
  const [r] = await db.select().from(richiesteClientiTable).where(eq(richiesteClientiTable.id, id));
  if (!r || r.stato === "inoltrata") return { inoltrata: 0, impresa: [] };

  const scelte = scegliImprese(await candidate(r), r);
  if (scelte.length === 0) {
    if (r.stato === "nuova") {
      await db.update(richiesteClientiTable).set({ stato: "senza_imprese" }).where(and(eq(richiesteClientiTable.id, id), eq(richiesteClientiTable.stato, "nuova")));
      await sendRichiestaClienteEmail({ tipo: "in_attesa", email: r.email, nome: r.nome, lavoro: etichettaLavoro(r.lavoro), provincia: provinceName(r.provincia), cancellaUrl: cancellaUrl(r), eliminaDopo: r.eliminaDopo, avvisami: r.avvisami, imprese: [] }).catch((err) =>
        logger.error({ err }, "richieste: email al cliente (in attesa) non partita"),
      );
    }
    return { inoltrata: 0, impresa: [] };
  }

  const ids = scelte.map((s) => s.userId);
  const [presa] = await db
    .update(richiesteClientiTable)
    .set({ stato: "inoltrata", inoltrataA: ids, avvisatoAt: new Date() })
    .where(and(eq(richiesteClientiTable.id, id), eq(richiesteClientiTable.stato, r.stato)))
    .returning({ id: richiesteClientiTable.id });
  if (!presa) return { inoltrata: 0, impresa: [] };

  const profili = await db
    .select({ userId: businessProfilesTable.userId, companyName: businessProfilesTable.companyName, email: businessProfilesTable.email, phone: businessProfilesTable.phone })
    .from(businessProfilesTable)
    .where(inArray(businessProfilesTable.userId, ids));

  const note = noteLead(r);
  for (const p of profili) {
    try {
      const [lead] = await db
        .insert(leadsTable)
        .values({
          userId: p.userId,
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
          notes: note,
        })
        .returning({ id: leadsTable.id });
      await db.insert(leadEventsTable).values([
        { leadId: lead!.id, userId: p.userId, type: "created", payload: { source: "richiesta_prevai", lavoro: r.lavoro, provincia: r.provincia } },
        { leadId: lead!.id, userId: p.userId, type: "consent_recorded", payload: { consentSource: "richiesta_prevai", consensoVersione: r.consensoVersione } },
      ]);
      await db.update(richiesteImpreseTable).set({ ultimaRichiestaAt: new Date() }).where(eq(richiesteImpreseTable.userId, p.userId));
      await createNotification({
        userId: p.userId,
        type: "lead_new",
        title: `Nuova richiesta da PrevAI: ${etichettaLavoro(r.lavoro)}`,
        body: `${r.nome}, ${provinceName(r.provincia)}. ${etichettaTempi(r.tempi)}.`,
        link: "/dashboard/leads",
        entityType: "lead",
        entityId: lead!.id,
      });
      if (p.email) {
        await sendRichiestaImpresaEmail({ toEmail: p.email, nomeCliente: r.nome, emailCliente: r.email, telefonoCliente: r.telefono, lavoro: etichettaLavoro(r.lavoro), zona: `${provinceName(r.provincia)}${r.cap ? `, CAP ${r.cap}` : ""}`, tempi: etichettaTempi(r.tempi), descrizione: r.descrizione }).catch((err) =>
          logger.error({ err, userId: p.userId }, "richieste: email all'impresa non partita"),
        );
      }
    } catch (err) {
      logger.error({ err, userId: p.userId, richiesta: id }, "richieste: lead non creato per un'impresa");
    }
  }

  await sendRichiestaClienteEmail({
    tipo: opts.daCron ? "trovate" : "inviata",
    email: r.email,
    nome: r.nome,
    lavoro: etichettaLavoro(r.lavoro),
    provincia: provinceName(r.provincia),
    cancellaUrl: cancellaUrl(r),
    eliminaDopo: r.eliminaDopo,
    avvisami: r.avvisami,
    imprese: profili.map((p) => ({ nome: p.companyName || "Impresa", telefono: p.phone, email: p.email })),
  }).catch((err) => logger.error({ err }, "richieste: email al cliente non partita"));

  return { inoltrata: profili.length, impresa: ids };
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
    const e = await inoltraRichiesta(id, { daCron: true });
    if (e.inoltrata > 0) inoltrate++;
  }
  return { riprovate: inAttesa.length, inoltrate };
}
