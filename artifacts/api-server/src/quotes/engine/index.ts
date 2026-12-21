// MOTORE-1 (docs/PIANO-AZIONE.md riga 90) — il motore dei preventivi.
//
// Un motore solo per sito, WhatsApp, assistente e widget (prima erano tre copie, e solo quella del
// sito guardava i prezzi imparati). Fa sempre le stesse cose, nello stesso ordine:
//   1. carica i prezzi di riferimento dell'impresa e del luogo (engine/prices.ts);
//   2. chiede al modello voci, quantità e una stima, in formato obbligato (engine/schema.ts);
//   3. mette il prezzo di ogni voce dalla prima fonte che ce l'ha, e segna «da controllare»
//      quelle che restano una stima;
//   4. pulisce unità e descrizioni, ricalcola ogni totale, controlla quantità ed euro al mq.
// Ritorna il preventivo pronto da salvare e il suo «originale» (DATI-1) con la fonte di ogni prezzo.
// Le bozze mai inviate non entrano più nel prompt: lo storico sono solo i preventivi usciti.
import { openai } from "@workspace/integrations-openai-ai-server";
import { db, businessProfilesTable, hasFeature, type QuoteClientData } from "@workspace/db";
import { eq } from "drizzle-orm";
import { recordAiUsage } from "../../lib/usage.js";
import { resolveQuoteTaxRate } from "../../lib/tax.js";
import { trackEvent } from "../../lib/telemetry.js";
import { jobPlace, type JobPlace } from "../priceCapture.js";
import { priceAndAssemble, type EngineQuote, type EngineRequest, type EngineUsage } from "./assemble.js";
import { loadPriceRefs, refsPrompt, type PriceRef } from "./prices.js";
import { DESCRIPTION_QUALITY_GUIDANCE, ENGINE_PROMPT, REGIONAL_PRICING_GUIDANCE, WIDGET_RULES, imagesContext, misureContext, placeContext, targetTotalContext, templateContext } from "./prompt.js";
import { parseAiQuote, QUOTE_JSON_SCHEMA } from "./schema.js";

export {
  assembleComputo, withSources, DEFAULT_PAYMENT_TERMS, DEFAULT_QUOTE_TITLE,
  type ComputoChapter, type EngineChannel, type EngineQuote, type EngineRequest,
} from "./assemble.js";

type EngineErrorCode = "AI_INVALID_OUTPUT" | "AI_IMAGE_REFUSAL" | "AI_EMPTY_QUOTE";
/** Il modello non ha dato un preventivo usabile: le rotte lo traducono in un 422 per l'utente. */
export class EngineError extends Error {
  constructor(public readonly code: EngineErrorCode, message: string) {
    super(message);
    this.name = "EngineError";
  }
}

/** Il costo scritto su quotes.api_cost, con le stesse tariffe di sempre (il conto vero sta in usage_events). */
function apiCost(model: string, promptTokens: number, completionTokens: number): number {
  const isMini = model.includes("mini");
  const isGpt4 = model.includes("gpt-4o") && !isMini;
  return promptTokens * (isMini ? 0.00000015 : isGpt4 ? 0.000005 : 0.00000059) + completionTokens * (isMini ? 0.0000006 : isGpt4 ? 0.000015 : 0.00000079);
}

// ── Contesto ─────────────────────────────────────────────────────────────────

export type EngineContext = { profile: typeof businessProfilesTable.$inferSelect | undefined; place: JobPlace; refs: PriceRef[] };

/** Chi è l'impresa, dove si fa il lavoro e con quali prezzi di riferimento. */
export async function loadEngineContext(p: { userId: string; client?: QuoteClientData | null; jobCity?: string | null; jobProvince?: string | null; requestText: string }): Promise<EngineContext> {
  const [profile] = await db.select().from(businessProfilesTable).where(eq(businessProfilesTable.userId, p.userId));
  const place = jobPlace({ jobCity: p.jobCity, quoteProvince: p.jobProvince, client: p.client, company: profile ? { province: profile.province, city: profile.city } : null });
  const refs = await loadPriceRefs({ userId: p.userId, place, requestText: p.requestText, includeImported: !!profile && hasFeature(profile, "quote_import") });
  return { profile, place, refs };
}

// ── Il modello ───────────────────────────────────────────────────────────────

type ChatMessage = { role: "system"; content: string } | { role: "user"; content: string | ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string; detail: "high" } })[] };

async function askModel(p: { messages: ChatMessage[]; hasImages: boolean; maxTokens: number }): Promise<{ content: string; model: string; usage: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } | undefined }> {
  // Il modello grande per tutti: con quello piccolo le voci si perdono, i refusi restano e le
  // righe di riferimento vengono citate a caso (prove del 2026-12-20). Costa meno di mezzo
  // centesimo a preventivo.
  const model = process.env.AI_MODEL ?? "gpt-4o";
  const body = { model, max_completion_tokens: p.maxTokens, temperature: 0.2, messages: p.messages };
  // Lo schema imposto vale per il testo; con le foto il modello di visione accetta solo «JSON».
  const strict = { type: "json_schema" as const, json_schema: { name: "preventivo", strict: true, schema: QUOTE_JSON_SCHEMA as unknown as Record<string, unknown> } };
  let completion;
  try {
    completion = await openai.chat.completions.create({ ...body, response_format: p.hasImages ? { type: "json_object" } : strict });
  } catch (err) {
    // Un fornitore o un modello che non accetta il formato risponde 400: si riprova chiedendo solo JSON, poi senza niente.
    if ((err as { status?: number }).status !== 400) throw err;
    try {
      completion = await openai.chat.completions.create({ ...body, response_format: { type: "json_object" } });
    } catch (err2) {
      if ((err2 as { status?: number }).status !== 400) throw err2;
      completion = await openai.chat.completions.create(body);
    }
  }
  return { content: completion.choices[0]?.message?.content ?? "", model: completion.model || model, usage: completion.usage ?? undefined };
}

function correctionMessage(c: NonNullable<EngineRequest["correction"]>): string {
  const current = {
    titolo_riga1: c.current.titoloRiga1,
    titolo_riga2: c.current.titoloRiga2,
    cliente: c.current.cliente,
    descrizione_generale: c.current.descrizioneGenerale,
    capitoli: c.current.capitoli.map((cap) => ({
      lettera: cap.lettera, titolo: cap.titolo, osservazione: cap.osservazione,
      voci: cap.voci.map((v) => ({ descrizione: v.descrizione, um: v.um, quantita: v.quantita, prezzo_unitario: v.prezzoUnitario, rif: null })),
    })),
    sconto_percentuale: c.current.scontoPercentuale,
    iva_percentuale: c.current.ivaPercentuale,
    condizioni_pagamento: c.current.condizioniPagamento,
    note: c.current.note,
  };
  return `Modifica il preventivo qui sotto applicando questa istruzione dell'impresa: "${c.instruction}"

PREVENTIVO ATTUALE (JSON):
${JSON.stringify(current)}

Restituisci il preventivo COMPLETO aggiornato, con la stessa forma. Le voci che l'istruzione non tocca restano identiche, con lo stesso prezzo unitario. SOLO JSON, nessun testo extra.`;
}

// ── Il giro ──────────────────────────────────────────────────────────────────

/** Genera (o corregge) un preventivo. Lancia EngineError se il modello non dà niente di usabile. `context` solo nelle prove: di norma lo carica il motore. */
export async function generateQuote(p: EngineRequest, context?: EngineContext): Promise<EngineQuote> {
  const images = p.imageDataUrls ?? [];
  const hasImages = images.length > 0;
  const requestText = `${p.rawInput}\n${p.correction?.instruction ?? ""}`;
  const event = p.correction || p.regeneration ? "quote_regeneration" : "quote_generation";
  const startedAt = Date.now();
  trackEvent(p.userId, `${event}_started`, { channel: p.channel, rawInputLength: p.rawInput.length, templateId: p.templateId, hasImages });

  try {
    const { profile, place, refs } = context ?? await loadEngineContext({ userId: p.userId, client: p.client, jobCity: p.jobCity, jobProvince: p.jobProvince, requestText: `${requestText}\n${p.documentText ?? ""}` });
    const ivaHint = resolveQuoteTaxRate(undefined, profile?.province);

    const text = p.correction ? correctionMessage(p.correction) : (p.userMessage ?? p.rawInput);
    const system = [
      p.channel === "widget" ? `${ENGINE_PROMPT}\n\n${WIDGET_RULES}` : ENGINE_PROMPT,
      REGIONAL_PRICING_GUIDANCE,
      DESCRIPTION_QUALITY_GUIDANCE,
      refsPrompt(refs),
      misureContext(p.misure),
      placeContext(place),
      targetTotalContext(p.targetTotalEur, ivaHint),
      templateContext(p.templateId),
      hasImages ? imagesContext(images.length) : "",
    ].filter(Boolean);
    const messages: ChatMessage[] = [
      ...system.map((content) => ({ role: "system" as const, content })),
      { role: "user", content: hasImages ? [{ type: "text", text }, ...images.map((url) => ({ type: "image_url" as const, image_url: { url, detail: "high" as const } }))] : text },
    ];

    const answer = await askModel({ messages, hasImages, maxTokens: p.channel === "widget" ? 4096 : 16384 });
    recordAiUsage({ userId: p.userId, model: answer.model, kind: hasImages ? "ai_vision" : "ai_text", usage: answer.usage, relatedEntityType: p.channel === "widget" ? "widget_quote" : event });
    const promptTokens = answer.usage?.prompt_tokens ?? 0;
    const completionTokens = answer.usage?.completion_tokens ?? 0;
    const usage: EngineUsage = { model: answer.model, promptTokens, completionTokens, totalTokens: answer.usage?.total_tokens ?? promptTokens + completionTokens, apiCost: apiCost(answer.model, promptTokens, completionTokens) };

    const ai = parseAiQuote(answer.content);
    if (!ai) {
      p.log.error({ content: answer.content.slice(0, 2000), hasImages, channel: p.channel }, "Engine: the model did not return a readable quote");
      const refusal = /mi dispiace|mi spiace|non (posso|riesco)|sorry|i cannot|i can't/i.test(answer.content);
      throw new EngineError(refusal && hasImages ? "AI_IMAGE_REFUSAL" : "AI_INVALID_OUTPUT", "The model did not return a valid quote");
    }

    const quote = priceAndAssemble({ ai, refs, place, request: p, ivaPercentuale: resolveQuoteTaxRate(ai.ivaPercentuale, profile?.province), usage });
    if (quote.capitoli.length === 0 || !(quote.totale > 0)) {
      p.log.error({ ai, hasImages, channel: p.channel }, "Engine: empty or zero-value quote");
      throw new EngineError("AI_EMPTY_QUOTE", "The model returned an empty quote");
    }
    if (quote.context.avvisi?.length) p.log.warn({ userId: p.userId, channel: p.channel, avvisi: quote.context.avvisi.map((a) => a.codice) }, "Engine: quote generated with warnings");
    trackEvent(p.userId, `${event}_completed`, {
      channel: p.channel, latencyMs: Date.now() - startedAt, model: usage.model, promptTokens, completionTokens, totalTokens: usage.totalTokens,
      chaptersCount: quote.capitoli.length, totalAmount: quote.totale.toFixed(2), fonti: quote.context.fonti, avvisi: quote.context.avvisi?.length ?? 0,
    });
    return quote;
  } catch (err) {
    trackEvent(p.userId, `${event}_failed`, { channel: p.channel, latencyMs: Date.now() - startedAt, error: err instanceof Error ? err.message : String(err) });
    throw err;
  }
}

/** Il messaggio per l'utente quando il motore non ha dato un preventivo (le rotte rispondono 422). */
export function engineErrorBody(code: EngineError["code"], hasImages: boolean): { error: string; code: string } {
  if (code === "AI_IMAGE_REFUSAL") return { code, error: "The AI couldn't interpret the attached images. Try rephrasing the text description with more details (measurements, materials, work items), or upload clearer photos." };
  if (code === "AI_INVALID_OUTPUT") return { code, error: "The AI didn't return a valid quote. Please try again in a moment or rephrase your request." };
  return {
    code,
    error: hasImages
      ? "The AI couldn't extract useful information from the images. Try adding more detail to the text description (work items, measurements, materials)."
      : "The AI couldn't generate a quote from the description provided. Try adding more detail (work items, measurements, materials).",
  };
}
