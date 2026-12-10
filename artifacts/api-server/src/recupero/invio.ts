// FUNNEL-5: il giro di ogni giorno (chiamato da /api/cron/tick). Trova chi è
// in una sequenza, calcola il passo dovuto (sequenze.ts), prenota la riga in
// recupero_invii e solo dopo manda l'email; se l'invio fallisce la riga si
// toglie e il giro di domani riprova.
//
// Destinatari: la stessa base legale delle campagne (filtroDestinatari:
// email verificata, non disiscritto, nessun rimbalzo o segnalazione di spam,
// nessuna cancellazione dell'account in corso). Interruttore di emergenza:
// RECUPERO_EMAIL_DISATTIVO=true su Vercel ferma tutto senza un rilascio.

import { db, recuperoInviiTable } from "@workspace/db";
import { MARKET, richiesteAperte } from "@workspace/config";
import { and, eq, sql, type SQL } from "drizzle-orm";
import { resendOrThrow } from "../lib/emailUtils.js";
import { logger } from "../lib/logger.js";
import { campaignHeaders } from "../lib/emailCampaign.js";
import { filtroDestinatari } from "../campaigns/audiences.js";
import { CAMPAIGN_FROM, firstName, getSenderIdentity, preferencesFor, unsubscribeUrl } from "../campaigns/service.js";
import { buildEmailRecupero } from "./email.js";
import { RECUPERO_DAL, SEQUENZE, passoDovuto, type InvioFatto, type SequenzaId } from "./sequenze.js";

/** Al massimo tante email per sequenza a giro: un errore non diventa mai un invio di massa. */
export const RECUPERO_MAX_PER_GIRO = 100;

type Candidato = { userId: string; email: string; name: string; inizio: Date; inviati: InvioFatto[] };

function inviatiSql(seq: SequenzaId): SQL {
  return sql`coalesce((select json_agg(json_build_object('passo', r.passo, 'inviatoAt', r.inviato_at)) from recupero_invii r where r.user_id = u.id and r.sequenza = ${seq}), '[]'::json)`;
}

/** Chi è nella sequenza oggi. Solo titolari d'impresa (business_profiles), mai chi paga già. */
function condizione(seq: SequenzaId): { inizio: SQL; dove: SQL } {
  const finestra = SEQUENZE[seq].finestraGiorni + 1;
  if (seq === "primo_preventivo") {
    // auth_user.created_at è senza fuso (better-auth scrive in UTC): lo si dice esplicitamente.
    const creato = sql`(u.created_at at time zone 'UTC')`;
    return {
      inizio: creato,
      dove: sql`${creato} >= ${RECUPERO_DAL.toISOString()}::timestamptz
        and ${creato} > now() - make_interval(days => ${finestra})
        and not exists (select 1 from quotes q where q.user_id = u.id)`,
    };
  }
  return {
    inizio: sql`bp.trial_started_at`,
    dove: sql`bp.trial_started_at >= ${RECUPERO_DAL.toISOString()}::timestamptz
      and bp.trial_started_at > now() - make_interval(days => ${finestra})
      and not exists (
        select 1 from richieste_imprese ri
        where ri.user_id = u.id and ri.attive = true and jsonb_array_length(ri.province) > 0 and jsonb_array_length(ri.mestieri) > 0
      )`,
  };
}

async function candidati(seq: SequenzaId): Promise<Candidato[]> {
  const { inizio, dove } = condizione(seq);
  const res = await db.execute(sql`
    select u.id as "userId", lower(u.email) as email, u.name as name, ${inizio} as inizio, ${inviatiSql(seq)} as inviati
    from auth_user u
    join business_profiles bp on bp.user_id = u.id
    left join marketing_preferences mp on mp.user_id = u.id
    where ${filtroDestinatari()}
      and coalesce(bp.subscription_status, '') <> 'active'
      and ${dove}
    order by ${inizio}
    limit 1000`);
  return (res.rows as Array<Record<string, unknown>>).map((r) => ({
    userId: String(r.userId),
    email: String(r.email),
    name: String(r.name ?? ""),
    inizio: r.inizio instanceof Date ? r.inizio : new Date(String(r.inizio)),
    inviati: ((r.inviati as Array<{ passo: number; inviatoAt: string }>) ?? []).map((i) => ({ passo: Number(i.passo), inviatoAt: new Date(i.inviatoAt) })),
  }));
}

export type RisultatoSequenza = { inviate: number; errori: number } | "spenta";
export type RisultatoRecupero = { disattivo: true } | { senzaResend: true } | Record<SequenzaId, RisultatoSequenza>;

export async function runRecupero(now = new Date(), env: NodeJS.ProcessEnv = process.env): Promise<RisultatoRecupero> {
  if (env.RECUPERO_EMAIL_DISATTIVO === "true") return { disattivo: true };
  if (!env.RESEND_API_KEY) return { senzaResend: true };
  const identita = await getSenderIdentity();
  return {
    primo_preventivo: await giro("primo_preventivo", now, identita),
    // Senza il servizio delle richieste aperto (D27) l'email della zona non ha niente da offrire.
    zona: richiesteAperte(env) ? await giro("zona", now, identita) : "spenta",
  };
}

async function giro(seq: SequenzaId, now: Date, identita: string | null): Promise<RisultatoSequenza> {
  let inviate = 0;
  let errori = 0;
  for (const c of await candidati(seq)) {
    if (inviate + errori >= RECUPERO_MAX_PER_GIRO) break;
    const passo = passoDovuto(SEQUENZE[seq], c.inizio, c.inviati, now);
    if (passo === null) continue;
    // Prima la prenotazione: se un altro giro è partito insieme, la chiave primaria lo ferma.
    const [preso] = await db
      .insert(recuperoInviiTable)
      .values({ userId: c.userId, sequenza: seq, passo, inviatoAt: now })
      .onConflictDoNothing()
      .returning({ userId: recuperoInviiTable.userId });
    if (!preso) continue;
    const chiave = and(eq(recuperoInviiTable.userId, c.userId), eq(recuperoInviiTable.sequenza, seq), eq(recuperoInviiTable.passo, passo));
    try {
      const pref = (await preferencesFor([c.userId])).get(c.userId);
      if (!pref || pref.unsubscribed) {
        await db.delete(recuperoInviiTable).where(chiave);
        continue;
      }
      const url = unsubscribeUrl(pref.token);
      const email = buildEmailRecupero(seq, passo, { firstName: firstName(c.name), unsubscribeUrl: url, senderIdentity: identita });
      const { data, error } = await resendOrThrow().emails.send({
        from: CAMPAIGN_FROM,
        to: [c.email],
        replyTo: MARKET.supportEmail,
        subject: email.subject,
        html: email.html,
        headers: campaignHeaders(url),
      });
      if (error) throw new Error(error.message);
      await db.update(recuperoInviiTable).set({ resendId: data?.id ?? null }).where(chiave);
      inviate++;
    } catch (err) {
      errori++;
      logger.error({ err, userId: c.userId, seq, passo }, "Email di recupero non inviata: riprova domani");
      await db.delete(recuperoInviiTable).where(chiave).catch(() => undefined);
    }
  }
  return { inviate, errori };
}
