// MOTORE-1 — correzione dei refusi nelle descrizioni che arrivano dall'impresa così come sono
// (un computo incollato o caricato: lì il modello non riscrive niente). Le richieste dettate a
// voce portano errori che un correttore non vede perché sono parole vere: «punteggio» per
// «ponteggio», «rasante armatta». Li corregge il modello, e il server accetta una correzione solo
// se è piccola e non tocca i numeri: una frase riscritta resta com'era.
// Non lancia mai e ha un tempo massimo: senza risposta le descrizioni restano quelle dell'impresa.
import { openai } from "@workspace/integrations-openai-ai-server";
import type { QuoteChapter } from "@workspace/db";
import { recordAiUsage } from "../../lib/usage.js";
import { logger } from "../../lib/logger.js";
import { acceptCorrection } from "./checks.js";

const TYPO_PROMPT = `Sei un correttore di bozze per preventivi edili italiani.
Ricevi un elenco di descrizioni di lavorazioni (JSON: {"d": ["...", "..."]}). Molte sono dettate a voce o scritte di fretta.
Correggi SOLO refusi, errori di battitura ed errori di dettatura nei termini di cantiere (esempi: «punteggio» → «ponteggio», «rasante armatta» → «rasante armato», «cartongeso» → «cartongesso», «intonacco» → «intonaco», «piastrele» → «piastrelle»).
NON riformulare, NON aggiungere o togliere parole, NON cambiare numeri, misure, marche, sigle o unità. Se una descrizione è già corretta restituiscila identica.
Rispondi SOLO con JSON: {"d": ["...", "..."]} con lo stesso numero di elementi, nello stesso ordine.`;

const TYPO_SCHEMA = { type: "object", additionalProperties: false, required: ["d"], properties: { d: { type: "array", items: { type: "string" } } } } as const;

const MAX_LINES = 150;
const TIMEOUT_MS = 12_000;

/** Corregge i refusi nelle descrizioni dei capitoli. Ritorna i capitoli (gli stessi se non cambia niente) e quante voci ha toccato. */
export async function fixTypos<T extends QuoteChapter>(capitoli: T[], userId: string): Promise<{ capitoli: T[]; fixed: number }> {
  const flat = capitoli.flatMap((c, ci) => c.voci.map((v, vi) => ({ ci, vi, d: v.descrizione })));
  if (flat.length === 0 || flat.length > MAX_LINES) return { capitoli, fixed: 0 };
  try {
    const body = {
      model: "gpt-4o-mini",
      temperature: 0,
      max_completion_tokens: 8192,
      messages: [{ role: "system" as const, content: TYPO_PROMPT }, { role: "user" as const, content: JSON.stringify({ d: flat.map((f) => f.d) }) }],
    };
    const opts = { timeout: TIMEOUT_MS, maxRetries: 0 };
    let completion;
    try {
      completion = await openai.chat.completions.create({ ...body, response_format: { type: "json_schema", json_schema: { name: "descrizioni", strict: true, schema: TYPO_SCHEMA } } }, opts);
    } catch (err) {
      if ((err as { status?: number }).status !== 400) throw err;
      completion = await openai.chat.completions.create({ ...body, response_format: { type: "json_object" } }, opts);
    }
    recordAiUsage({ userId, model: completion.model || "gpt-4o-mini", kind: "ai_text", usage: completion.usage, relatedEntityType: "quote_typos" });
    const parsed = JSON.parse(completion.choices[0]?.message?.content ?? "{}") as { d?: unknown };
    const answers: unknown[] | null = Array.isArray(parsed.d) ? parsed.d : null;
    if (!answers || answers.length !== flat.length) return { capitoli, fixed: 0 };
    const next = capitoli.map((c) => ({ ...c, voci: c.voci.map((v) => ({ ...v })) }));
    let fixed = 0;
    flat.forEach((f, i) => {
      const corrected = answers[i];
      if (typeof corrected !== "string" || !acceptCorrection(f.d, corrected)) return;
      next[f.ci]!.voci[f.vi]!.descrizione = corrected.trim();
      fixed++;
    });
    return fixed > 0 ? { capitoli: next, fixed } : { capitoli, fixed: 0 };
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : String(err), lines: flat.length }, "Typo pass skipped (MOTORE-1)");
    return { capitoli, fixed: 0 };
  }
}
