// FUNNEL-2 (riga 83, docs/FUNNEL-PLAN.md §2): le richieste di preventivo dei
// clienti finali da /richiedi-preventivo/.
//
// Chiuso finché il titolare non approva il testo del consenso (D27): lo dice
// `richiesteAperte()` di @workspace/config, che tiene chiuso anche con la
// variabile accesa se il testo è ancora in bozza. Da chiuso nessun dato
// personale entra nel database: la POST risponde 409.
//
// L'inoltro alle imprese è FUNNEL-3: qui la richiesta resta "nuova".
import { Router } from "express";
import { z } from "zod";
import { db, richiesteClientiTable } from "@workspace/db";
import {
  MARKET,
  RICHIESTE_CONSENSO_VERSIONE,
  RICHIESTE_LAVORI,
  RICHIESTE_TEMPI,
  CAP_REGEX,
  isProvinceCode,
  isRichiestaLavoro,
  provinceName,
  richiesteAperte,
  scadenzaRichiesta,
} from "@workspace/config";
import { eq } from "drizzle-orm";
import { ipRateLimiter } from "../lib/rateLimit.js";
import { logger } from "../lib/logger.js";
import { sendRichiestaConfermaEmail } from "../lib/email.js";

const router = Router();

const invioLimiter = ipRateLimiter({
  name: "richieste.invio",
  windowMs: 60 * 60_000,
  max: 5,
  message: "Troppe richieste da questa connessione. Riprova tra un'ora.",
});
const cancellaLimiter = ipRateLimiter({ name: "richieste.cancella", windowMs: 15 * 60_000, max: 20, message: "Troppi tentativi. Riprova tra poco." });

export const richiestaBody = z.object({
  lavoro: z.string().refine(isRichiestaLavoro, "lavoro"),
  provincia: z.string().trim().toUpperCase().refine(isProvinceCode, "provincia"),
  cap: z.string().trim().regex(CAP_REGEX).optional().or(z.literal("")).transform((v) => v || null),
  descrizione: z.string().trim().min(20).max(3000),
  tempi: z.enum(RICHIESTE_TEMPI.map((t) => t.id) as [string, ...string[]]),
  nome: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(200),
  telefono: z.string().trim().max(40).optional().transform((v) => v || null),
  /** Deve essere true: senza consenso la richiesta non ha senso (e non si salva). */
  consenso: z.literal(true),
  /** La versione del testo che il cliente ha visto: deve essere quella attuale. */
  consensoVersione: z.literal(RICHIESTE_CONSENSO_VERSIONE),
  avvisami: z.boolean().default(false),
  paginaOrigine: z.string().trim().max(300).regex(/^\//).optional().transform((v) => v?.split("?")[0] ?? null),
  /** Campo nascosto: lo riempiono solo i bot. */
  sitoWeb: z.string().optional(),
});

router.get("/public/richieste/stato", (_req, res) => {
  res.json({ aperte: richiesteAperte(process.env), consensoVersione: RICHIESTE_CONSENSO_VERSIONE });
});

router.post("/public/richieste", invioLimiter, async (req, res) => {
  if (!richiesteAperte(process.env)) {
    res.status(409).json({ error: "CHIUSO", message: "Il servizio non è ancora attivo." });
    return;
  }
  const parsed = richiestaBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "INVALID", campi: parsed.error.issues.map((i) => String(i.path[0] ?? "")) });
    return;
  }
  const { sitoWeb, consenso, consensoVersione, ...d } = parsed.data;
  if (sitoWeb) {
    res.status(201).json({ ok: true });
    return;
  }
  try {
    const ora = new Date();
    const [riga] = await db
      .insert(richiesteClientiTable)
      .values({
        ...d,
        consensoInoltro: consenso,
        consensoVersione,
        consensoAt: ora,
        eliminaDopo: scadenzaRichiesta(ora),
      })
      .returning({ tokenCancella: richiesteClientiTable.tokenCancella, eliminaDopo: richiesteClientiTable.eliminaDopo });
    const lavoro = RICHIESTE_LAVORI.find((l) => l.slug === d.lavoro)!.label;
    await sendRichiestaConfermaEmail({
      email: d.email,
      nome: d.nome,
      lavoro,
      provincia: provinceName(d.provincia),
      cancellaUrl: `${MARKET.siteUrl}/richiedi-preventivo/cancella/?t=${encodeURIComponent(riga!.tokenCancella)}`,
      eliminaDopo: riga!.eliminaDopo,
    }).catch((err) => logger.error({ err }, "richieste: email di conferma non partita, la richiesta è salvata"));
    res.status(201).json({ ok: true });
  } catch (err) {
    logger.error({ err }, "richieste: richiesta non salvata");
    res.status(500).json({ error: "Internal server error", message: "Non siamo riusciti a salvare la richiesta. Riprova tra poco." });
  }
});

// Cancellazione con il link dell'email: cancella davvero la riga, non la segna.
router.post("/public/richieste/cancella", cancellaLimiter, async (req, res) => {
  const token = z.object({ t: z.string().uuid() }).safeParse(req.body);
  if (!token.success) {
    res.status(400).json({ error: "INVALID" });
    return;
  }
  try {
    const righe = await db.delete(richiesteClientiTable).where(eq(richiesteClientiTable.tokenCancella, token.data.t)).returning({ id: richiesteClientiTable.id });
    // Stessa risposta se non c'era: il link non deve dire se un token esiste.
    res.json({ ok: true, cancellata: righe.length > 0 });
  } catch (err) {
    logger.error({ err }, "richieste: cancellazione non riuscita");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
