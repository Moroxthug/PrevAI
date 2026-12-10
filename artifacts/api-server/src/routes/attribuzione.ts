// FUNNEL-1 (riga 82): l'app manda una volta sola il primo contatto salvato nel
// browser (pagina d'ingresso, sito di provenienza, UTM). Se c'è già una riga per
// l'utente non si tocca: conta il primo contatto, non l'ultimo.
import { Router } from "express";
import { z } from "zod";
import { db, attribuzioneIscrizioniTable } from "@workspace/db";
import { requireAuth, getUserId } from "../middlewares/authMiddleware.js";
import { logger } from "../lib/logger.js";

const router = Router();

const testo = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

const body = z.object({
  pagina: z.string().trim().min(1).max(300).regex(/^\//),
  provenienza: testo(200),
  utmSource: testo(120),
  utmMedium: testo(120),
  utmCampaign: testo(160),
  primaVisita: z.string().datetime(),
});

router.post("/attribuzione", requireAuth, async (req, res) => {
  const parsed = body.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "INVALID" });
    return;
  }
  const d = parsed.data;
  const primaVisita = new Date(d.primaVisita);
  // Una data nel futuro o di anni fa è un dato rotto: si salva l'ora attuale.
  const ora = Date.now();
  const valida = primaVisita.getTime() <= ora && ora - primaVisita.getTime() < 400 * 86_400_000;
  try {
    await db
      .insert(attribuzioneIscrizioniTable)
      .values({
        userId: getUserId(res),
        paginaIngresso: d.pagina.split("?")[0]!.split("#")[0]!,
        provenienza: d.provenienza,
        utmSource: d.utmSource,
        utmMedium: d.utmMedium,
        utmCampaign: d.utmCampaign,
        primaVisitaAt: valida ? primaVisita : new Date(),
      })
      .onConflictDoNothing();
    res.status(204).end();
  } catch (err) {
    logger.error({ err }, "attribuzione: non salvata");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
