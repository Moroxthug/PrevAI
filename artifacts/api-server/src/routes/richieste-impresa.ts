// FUNNEL-3/7: le richieste dei clienti dal lato dell'impresa.
//   · GET/PUT /richieste-impresa            — Impostazioni: interruttore, mestieri, province
//   · GET     /richieste-impresa/richieste  — le richieste aperte della sua zona (senza contatti) e quelle prese
//   · POST    /richieste-impresa/richieste/:id/prendi — la prende: inclusa nel piano, o Checkout da 5 €
// Funziona solo quando il servizio è aperto (D27): prima non ci sono richieste.
import { Router } from "express";
import { z } from "zod";
import { db, businessProfilesTable, richiesteClientiTable, richiesteImpreseTable } from "@workspace/db";
import { RICHIESTA_PREZZO_CENTS, RICHIESTE_CONSENSO_VERSIONE, RICHIESTE_PRIORITA_ORE, costoRichiestaCents, haPrioritaRichieste, isProvinceCode, isRichiestaLavoro, puoPrendere, richiesteAperte } from "@workspace/config";
import { and, desc, eq, sql } from "drizzle-orm";
import { requireAuth, getUserId } from "../middlewares/authMiddleware.js";
import { requirePermission } from "../middlewares/requirePermission.js";
import { getBaseUrl } from "../lib/baseUrl.js";
import { logger } from "../lib/logger.js";
import { consegnaRichiesta, impresaVedeRichiesta, riservaPerPagare, segnaPresa } from "../richieste/inoltro.js";
import { checkoutRichiesta } from "../richieste/pagamento.js";

const router = Router();

const body = z.object({
  attive: z.boolean(),
  mestieri: z.array(z.string().refine(isRichiestaLavoro)).max(16).transform((a) => [...new Set(a)]),
  province: z
    .array(z.string().trim().toUpperCase().refine(isProvinceCode))
    .max(10)
    .transform((a) => [...new Set(a)]),
});

async function profiloPiano(userId: string) {
  const [profilo] = await db
    .select({ province: businessProfilesTable.province, email: businessProfilesTable.email, subscriptionPlan: businessProfilesTable.subscriptionPlan, subscriptionStatus: businessProfilesTable.subscriptionStatus })
    .from(businessProfilesTable)
    .where(eq(businessProfilesTable.userId, userId));
  return profilo ?? { province: null, email: null, subscriptionPlan: null, subscriptionStatus: null };
}

async function stato(userId: string) {
  const [riga] = await db.select().from(richiesteImpreseTable).where(eq(richiesteImpreseTable.userId, userId));
  const profilo = await profiloPiano(userId);
  return {
    attive: riga?.attive ?? false,
    mestieri: riga?.mestieri ?? [],
    // Prima volta: la provincia della sede come proposta.
    province: riga ? riga.province : profilo.province ? [profilo.province] : [],
    ultimaRichiestaAt: riga?.ultimaRichiestaAt ?? null,
    /** 0 = inclusa nel piano; altrimenti il prezzo di ogni richiesta presa. */
    costoCents: costoRichiestaCents(profilo),
    prezzoCents: RICHIESTA_PREZZO_CENTS,
    priorita: haPrioritaRichieste(profilo),
    prioritaOre: RICHIESTE_PRIORITA_ORE,
    servizioAperto: richiesteAperte(process.env),
    consensoVersione: RICHIESTE_CONSENSO_VERSIONE,
  };
}

router.get("/richieste-impresa", requireAuth, async (_req, res) => {
  try {
    res.json(await stato(getUserId(res)));
  } catch (err) {
    logger.error({ err }, "richieste-impresa: lettura non riuscita");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/richieste-impresa", requireAuth, requirePermission("settings", "edit"), async (req, res) => {
  const parsed = body.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "INVALID", message: "Controlla mestieri e province." });
    return;
  }
  if (parsed.data.attive && (parsed.data.mestieri.length === 0 || parsed.data.province.length === 0)) {
    res.status(400).json({ error: "INVALID", message: "Scegli almeno un mestiere e una provincia." });
    return;
  }
  try {
    const userId = getUserId(res);
    await db
      .insert(richiesteImpreseTable)
      .values({ userId, ...parsed.data })
      .onConflictDoUpdate({ target: richiesteImpreseTable.userId, set: { ...parsed.data, updatedAt: new Date() } });
    res.json(await stato(userId));
  } catch (err) {
    logger.error({ err }, "richieste-impresa: salvataggio non riuscito");
    res.status(500).json({ error: "Internal server error" });
  }
});

/** Le richieste della zona: le aperte senza nome né contatti; le prese da questa impresa. */
router.get("/richieste-impresa/richieste", requireAuth, requirePermission("leads", "view"), async (_req, res) => {
  try {
    const userId = getUserId(res);
    const impostazioni = await stato(userId);
    const profilo = await profiloPiano(userId);
    const ora = new Date();
    const aperte = impostazioni.attive && impostazioni.mestieri.length && impostazioni.province.length
      ? await db
          .select({
            id: richiesteClientiTable.id,
            lavoro: richiesteClientiTable.lavoro,
            provincia: richiesteClientiTable.provincia,
            cap: richiesteClientiTable.cap,
            tempi: richiesteClientiTable.tempi,
            descrizione: richiesteClientiTable.descrizione,
            createdAt: richiesteClientiTable.createdAt,
            prioritaFino: richiesteClientiTable.prioritaFino,
            riservataDa: richiesteClientiTable.riservataDa,
            riservataFino: richiesteClientiTable.riservataFino,
          })
          .from(richiesteClientiTable)
          .where(
            and(
              eq(richiesteClientiTable.stato, "aperta"),
              sql`${JSON.stringify(impostazioni.mestieri)}::jsonb ? ${richiesteClientiTable.lavoro}`,
              sql`${JSON.stringify(impostazioni.province)}::jsonb ? ${richiesteClientiTable.provincia}`,
              sql`lower(${richiesteClientiTable.email}) <> lower(coalesce(${profilo.email ?? ""}, ''))`,
            ),
          )
          .orderBy(desc(richiesteClientiTable.createdAt))
          .limit(100)
      : [];
    const prese = await db
      .select({ id: richiesteClientiTable.id, lavoro: richiesteClientiTable.lavoro, provincia: richiesteClientiTable.provincia, cap: richiesteClientiTable.cap, nome: richiesteClientiTable.nome, presaAt: richiesteClientiTable.presaAt })
      .from(richiesteClientiTable)
      .where(eq(richiesteClientiTable.presaDa, userId))
      .orderBy(desc(richiesteClientiTable.presaAt))
      .limit(50);
    res.json({
      impostazioni,
      aperte: aperte.map(({ riservataDa, riservataFino, ...r }) => ({
        ...r,
        disponibile: puoPrendere(r, profilo, ora),
        inPagamentoDaAltri: !!riservataFino && riservataFino > ora && riservataDa !== userId,
      })),
      prese,
    });
  } catch (err) {
    logger.error({ err }, "richieste-impresa: elenco non riuscito");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/richieste-impresa/richieste/:id/prendi", requireAuth, requirePermission("leads", "edit"), async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(404).json({ error: "NOT_FOUND" });
    return;
  }
  try {
    const userId = getUserId(res);
    const [r] = await db.select().from(richiesteClientiTable).where(eq(richiesteClientiTable.id, id.data));
    if (!r || !(await impresaVedeRichiesta(r, userId))) {
      res.status(404).json({ error: "NOT_FOUND", message: "Questa richiesta non è della tua zona o non c'è più." });
      return;
    }
    if (r.stato !== "aperta") {
      res.status(409).json({ error: "PRESA", message: "Un'altra impresa l'ha già presa." });
      return;
    }
    const profilo = await profiloPiano(userId);
    if (!puoPrendere(r, profilo)) {
      res.status(409).json({ error: "PRIORITA", message: "Per ora la possono prendere solo le imprese Su misura.", dalle: r.prioritaFino });
      return;
    }
    const prioritaria = haPrioritaRichieste(profilo);
    if (costoRichiestaCents(profilo) === 0) {
      if (!(await segnaPresa(r.id, userId, prioritaria))) {
        res.status(409).json({ error: "PRESA", message: "Un'altra impresa l'ha appena presa." });
        return;
      }
      const leadId = await consegnaRichiesta(r.id, userId);
      res.json({ esito: "presa", leadId });
      return;
    }
    if (!(await riservaPerPagare(r.id, userId, prioritaria))) {
      res.status(409).json({ error: "IN_PAGAMENTO", message: "Un'altra impresa la sta prendendo in questo momento." });
      return;
    }
    const url = await checkoutRichiesta(r, userId, getBaseUrl());
    res.json({ esito: "pagamento", url });
  } catch (err) {
    logger.error({ err }, "richieste-impresa: presa non riuscita");
    res.status(500).json({ error: "Internal server error", message: "Non siamo riusciti a prendere la richiesta. Riprova." });
  }
});

export default router;
