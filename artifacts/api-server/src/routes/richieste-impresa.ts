// FUNNEL-3 (riga 84): Impostazioni → Richieste dei clienti. L'impresa sceglie se
// ricevere le richieste di /richiedi-preventivo/, per quali mestieri e province.
// Si può impostare con qualsiasi piano; le richieste arrivano solo con un piano
// a pagamento attivo (D28) e solo quando il servizio è aperto (D27).
import { Router } from "express";
import { z } from "zod";
import { db, businessProfilesTable, richiesteImpreseTable } from "@workspace/db";
import { RICHIESTE_CONSENSO_VERSIONE, isProvinceCode, isRichiestaLavoro, richiesteAperte } from "@workspace/config";
import { eq } from "drizzle-orm";
import { requireAuth, getUserId } from "../middlewares/authMiddleware.js";
import { requirePermission } from "../middlewares/requirePermission.js";
import { logger } from "../lib/logger.js";
import { pianoRiceveRichieste } from "../richieste/abbinamento.js";

const router = Router();

const body = z.object({
  attive: z.boolean(),
  mestieri: z.array(z.string().refine(isRichiestaLavoro)).max(16).transform((a) => [...new Set(a)]),
  province: z
    .array(z.string().trim().toUpperCase().refine(isProvinceCode))
    .max(10)
    .transform((a) => [...new Set(a)]),
});

async function stato(userId: string) {
  const [riga] = await db.select().from(richiesteImpreseTable).where(eq(richiesteImpreseTable.userId, userId));
  const [profilo] = await db
    .select({ province: businessProfilesTable.province, subscriptionPlan: businessProfilesTable.subscriptionPlan, subscriptionStatus: businessProfilesTable.subscriptionStatus })
    .from(businessProfilesTable)
    .where(eq(businessProfilesTable.userId, userId));
  return {
    attive: riga?.attive ?? false,
    mestieri: riga?.mestieri ?? [],
    // Prima volta: la provincia della sede come proposta.
    province: riga ? riga.province : profilo?.province ? [profilo.province] : [],
    ultimaRichiestaAt: riga?.ultimaRichiestaAt ?? null,
    pianoIdoneo: profilo ? pianoRiceveRichieste(profilo) : false,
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

export default router;
