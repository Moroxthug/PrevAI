// FUNNEL-6 (riga 87, docs/FUNNEL-PLAN.md §5): il rapporto del funnel per lo
// staff (admin → Funnel). Solo numeri aggregati, nessun dato personale dei
// clienti finali: le richieste si contano, non si leggono.
//
//  1. Iscrizioni per pagina d'ingresso (FUNNEL-1): quante, quante hanno fatto
//     il primo preventivo, quante pagano.
//  2. Richieste dei clienti (FUNNEL-2/3): per stato, per provincia e mestiere,
//     per pagina d'origine. Le richieste si cancellano dopo 90 giorni, quindi
//     il periodo non va oltre.
//  3. Risposta delle imprese: i lead "richiesta_prevai" che l'impresa ha
//     lavorato (contattato, preventivo, vinto o con un preventivo collegato).
//  4. Email di recupero (FUNNEL-5): inviate per passo e quanti, dopo,
//     hanno fatto il primo preventivo.

import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

export const PERIODI_FUNNEL = [7, 30, 90] as const;
export type PeriodoFunnel = (typeof PERIODI_FUNNEL)[number];

export function periodoFunnel(v: unknown): PeriodoFunnel {
  const n = Number(v);
  return (PERIODI_FUNNEL as readonly number[]).includes(n) ? (n as PeriodoFunnel) : 30;
}

/** Percentuale intera, o null se non c'è niente su cui calcolarla. */
export function percento(parte: number, totale: number): number | null {
  return totale > 0 ? Math.round((parte / totale) * 100) : null;
}

export type RigaIngresso = { pagina: string; iscritti: number; conPreventivo: number; paganti: number };
export type RigaConteggio = { chiave: string; richieste: number };
export type RigaImpresa = { userId: string; impresa: string | null; ricevute: number; lavorate: number };
export type RigaRecupero = { sequenza: string; passo: number; inviate: number; poiPreventivo: number };

export type RapportoFunnel = {
  giorni: PeriodoFunnel;
  iscrizioni: { totale: number; conAttribuzione: number; perPagina: RigaIngresso[]; perProvenienza: RigaConteggio[] };
  richieste: {
    totale: number;
    perStato: RigaConteggio[];
    perProvincia: RigaConteggio[];
    perLavoro: RigaConteggio[];
    perOrigine: RigaConteggio[];
    inAttesaAvvisami: number;
  };
  risposte: { lead: number; lavorati: number; perImpresa: RigaImpresa[] };
  recupero: RigaRecupero[];
  /** FUNNEL-7: richieste prese a 5 € (e rimborsate perché presa da un'altra impresa). */
  incassi: { pagate: number; rimborsate: number; incassoCents: number };
};

const n = (v: unknown) => Number(v ?? 0);
const righe = async <T>(q: ReturnType<typeof sql>) => (await db.execute(q)).rows as T[];

export async function rapportoFunnel(giorni: PeriodoFunnel): Promise<RapportoFunnel> {
  const dal = sql`now() - make_interval(days => ${giorni})`;
  // auth_user.created_at è senza fuso, in UTC.
  const iscritto = sql`(u.created_at at time zone 'UTC')`;

  const [tot] = await righe<{ totale: number; attr: number }>(sql`
    select count(*)::int as totale, count(a.user_id)::int as attr
    from auth_user u left join attribuzione_iscrizioni a on a.user_id = u.id
    where ${iscritto} >= ${dal} and u.email not like '%.invalid'`);

  const perPagina = await righe<Record<string, unknown>>(sql`
    select a.pagina_ingresso as pagina, count(*)::int as iscritti,
      count(*) filter (where exists (select 1 from quotes q where q.user_id = u.id))::int as con_preventivo,
      count(*) filter (where bp.subscription_status = 'active')::int as paganti
    from attribuzione_iscrizioni a
    join auth_user u on u.id = a.user_id
    left join business_profiles bp on bp.user_id = u.id
    where ${iscritto} >= ${dal} and u.email not like '%.invalid'
    group by a.pagina_ingresso
    order by iscritti desc, pagina
    limit 30`);

  const perProvenienza = await righe<Record<string, unknown>>(sql`
    select coalesce(nullif(a.provenienza, ''), 'diretto') as chiave, count(*)::int as richieste
    from attribuzione_iscrizioni a join auth_user u on u.id = a.user_id
    where ${iscritto} >= ${dal} and u.email not like '%.invalid'
    group by 1 order by 2 desc, 1 limit 15`);

  const conta = (col: ReturnType<typeof sql>) =>
    righe<Record<string, unknown>>(sql`
      select coalesce(${col}, '—') as chiave, count(*)::int as richieste
      from richieste_clienti where created_at >= ${dal}
      group by 1 order by 2 desc, 1 limit 20`);

  const [rTot] = await righe<{ totale: number; attesa: number }>(sql`
    select count(*)::int as totale,
      count(*) filter (where stato = 'senza_imprese' and avvisami and avvisato_at is null)::int as attesa
    from richieste_clienti where created_at >= ${dal}`);

  const lavorato = sql`(l.status in ('contacted', 'quoted', 'won') or l.quote_id is not null or l.last_contacted_at is not null)`;
  const [lTot] = await righe<{ lead: number; lavorati: number }>(sql`
    select count(*)::int as lead, count(*) filter (where ${lavorato})::int as lavorati
    from leads l where l.source = 'richiesta_prevai' and l.created_at >= ${dal}`);
  const perImpresa = await righe<Record<string, unknown>>(sql`
    select l.user_id as "userId", nullif(bp.company_name, '') as impresa, count(*)::int as ricevute,
      count(*) filter (where ${lavorato})::int as lavorate
    from leads l left join business_profiles bp on bp.user_id = l.user_id
    where l.source = 'richiesta_prevai' and l.created_at >= ${dal}
    group by l.user_id, bp.company_name
    order by ricevute desc
    limit 30`);

  const recupero = await righe<Record<string, unknown>>(sql`
    select r.sequenza, r.passo, count(*)::int as inviate,
      count(*) filter (where exists (select 1 from quotes q where q.user_id = r.user_id and q.created_at > r.inviato_at))::int as poi_preventivo
    from recupero_invii r
    where r.inviato_at >= ${dal} and r.resend_id is not null
    group by r.sequenza, r.passo
    order by r.sequenza, r.passo`);

  const chiavi = (rows: Record<string, unknown>[]): RigaConteggio[] => rows.map((r) => ({ chiave: String(r.chiave), richieste: n(r.richieste) }));

  const [inc] = await righe<Record<string, unknown>>(sql`
    select count(*) filter (where esito = 'presa')::int as pagate,
      count(*) filter (where esito = 'rimborsata')::int as rimborsate,
      coalesce(sum(importo_cents) filter (where esito = 'presa'), 0)::int as incasso
    from richieste_acquisti where created_at >= ${dal}`);

  return {
    giorni,
    incassi: { pagate: n(inc?.pagate), rimborsate: n(inc?.rimborsate), incassoCents: n(inc?.incasso) },
    iscrizioni: {
      totale: n(tot?.totale),
      conAttribuzione: n(tot?.attr),
      perPagina: perPagina.map((r) => ({ pagina: String(r.pagina), iscritti: n(r.iscritti), conPreventivo: n(r.con_preventivo), paganti: n(r.paganti) })),
      perProvenienza: chiavi(perProvenienza),
    },
    richieste: {
      totale: n(rTot?.totale),
      perStato: chiavi(await conta(sql`stato`)),
      perProvincia: chiavi(await conta(sql`provincia`)),
      perLavoro: chiavi(await conta(sql`lavoro`)),
      perOrigine: chiavi(await conta(sql`pagina_origine`)),
      inAttesaAvvisami: n(rTot?.attesa),
    },
    risposte: {
      lead: n(lTot?.lead),
      lavorati: n(lTot?.lavorati),
      perImpresa: perImpresa.map((r) => ({ userId: String(r.userId), impresa: (r.impresa as string | null) ?? null, ricevute: n(r.ricevute), lavorate: n(r.lavorate) })),
    },
    recupero: recupero.map((r) => ({ sequenza: String(r.sequenza), passo: n(r.passo), inviate: n(r.inviate), poiPreventivo: n(r.poi_preventivo) })),
  };
}
