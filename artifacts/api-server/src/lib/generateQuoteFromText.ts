import { db, quotesTable, businessProfilesTable } from "@workspace/db";
import { eq, count, sql } from "drizzle-orm";
import type { QuoteChapter, QuoteDiscount, QuoteCompanySnapshot, QuoteClientData, AiOriginalChapter, AiOriginalContext } from "@workspace/db";
import type { Logger } from "pino";
import { linkQuoteToClient } from "./clients.js";
import { pianoPagante } from "@workspace/config";
import { avviaProvaSeServe } from "../quotes/trial.js";
import { saveAiOriginal } from "../quotes/priceCapture.js";
import { generateQuote, type EngineChannel, type EngineQuote } from "../quotes/engine/index.js";

// MOTORE-1 (docs/PIANO-AZIONE.md riga 90): il prompt, la lettura della risposta e i prezzi stanno
// nel motore (quotes/engine), lo stesso del sito e del widget. Qui restano l'anteprima di WhatsApp
// e dell'assistente (un preventivo non ancora salvato, che l'impresa può correggere a parole) e i
// due prompt che riscrivono le descrizioni.

export const CAPITOLATO_REWRITE_PROMPT = `Sei un redattore esperto di CAPITOLATI TECNICI professionali per il settore edilizio e impiantistico italiano.

Per ogni voce del preventivo, riscrivi la "descrizione" in stile CAPITOLATO SPECIALE D'APPALTO professionale, con ALMENO 4-6 linee tecniche in italiano formale:
- Descrivi con precisione le operazioni eseguite e le modalità esecutive (ciclo lavorativo, tecniche, successione delle fasi)
- Specifica materiali, prodotti e componenti con caratteristiche tecniche e standard normativi italiani/europei (UNI, CEI, UNI EN, D.Lgs., D.M.)
- Indica le caratteristiche di qualità, resistenza, classe o certificazione richieste per i materiali
- Indica esplicitamente cosa è COMPRESO nella voce (es. "Compresi carico, trasporto, smaltimento a discarica autorizzata...")
- Indica eventuali ESCLUSIONI rilevanti e/o oneri a carico del committente (es. "Esclusi lavori di...")
- Mantieni invariati: um, quantita, prezzo_unitario, totale, lettera, titolo, osservazione, subtotale
- Scrivi tutti i testi in italiano

REGOLA FONDAMENTALE: restituisci SOLO JSON valido con questa struttura esatta (nessun testo aggiuntivo):
{
  "capitoli": [
    {
      "lettera": "A",
      "titolo": "...",
      "osservazione": "...",
      "voci": [
        {
          "descrizione": "Descrizione tecnica in stile capitolato...",
          "um": "...",
          "quantita": 0,
          "prezzo_unitario": 0,
          "totale": 0
        }
      ],
      "subtotale": 0
    }
  ]
}`;

/** Prompt per l'arricchimento rapido delle voci da computo tabellare. */
export const ENRICH_VOCI_PROMPT = `Sei un tecnico edile italiano esperto in capitolati speciali d'appalto.
Per ogni voce ricevi: indice (i), capitolo (cap), titolo breve (t), unità di misura (um).
Genera una descrizione professionale in italiano stile CAPITOLATO SPECIALE D'APPALTO:
- Prima riga: copia esatta del titolo breve (t)
- Seconda riga: descrizione tecnica concisa (1-2 righe) delle operazioni, materiali, lavorazioni incluse, norme di riferimento
Usa "\\n" come separatore tra titolo e descrizione.
OUTPUT: solo JSON array nel formato [{"i":0,"d":"Titolo\\nDescrizione tecnica..."},...]
IMPORTANTISSIMO: output SOLO JSON puro, nessuna spiegazione, nessun markdown.`;

// ── Public types ────────────────────────────────────────────────────────────────

/** Un preventivo generato ma non ancora salvato: WhatsApp lo tiene nella sessione fra un messaggio e l'altro. */
export type PendingQuoteData = {
  rawInput: string;
  titoloPreventivoRiga1: string;
  titoloPreventivoRiga2: string;
  numeroPreventivoData: string;
  clientData: QuoteClientData;
  companySnapshot: QuoteCompanySnapshot | null;
  descrizioneGenerale: string;
  capitoli: QuoteChapter[];
  sconto: QuoteDiscount | null;
  condizioniPagamento: string[];
  subtotale: string;
  ivaPercentuale: string;
  ivaValore: string;
  totale: string;
  note: string;
  capitolatoPro: boolean;
  templateId?: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  modelUsed?: string;
  apiCost?: number;
  /** MOTORE-1: le stesse voci con la fonte di ogni prezzo, e cosa c'era intorno. Vanno nell'originale al salvataggio. */
  original?: AiOriginalChapter[];
  engineContext?: AiOriginalContext;
};

// ── Internal helpers ────────────────────────────────────────────────────────────

async function loadProfile(userId: string) {
  const [profile] = await db.select().from(businessProfilesTable).where(eq(businessProfilesTable.userId, userId));
  return profile;
}

function toPending(quote: EngineQuote, p: { rawInput: string; templateId?: string; clientData: QuoteClientData; numeroPreventivoData?: string; profile: typeof businessProfilesTable.$inferSelect | undefined }): PendingQuoteData {
  const { profile } = p;
  return {
    rawInput: p.rawInput,
    titoloPreventivoRiga1: quote.titoloRiga1,
    titoloPreventivoRiga2: quote.titoloRiga2,
    // Il numero lo assegna il server al salvataggio.
    numeroPreventivoData: p.numeroPreventivoData ?? "",
    clientData: p.clientData,
    companySnapshot: profile
      ? {
          companyName: profile.companyName,
          vatNumber: profile.vatNumber ?? undefined,
          address: profile.address ?? undefined,
          phone: profile.phone ?? undefined,
          email: profile.email ?? undefined,
          logoUrl: profile.logoUrl ?? undefined,
        }
      : null,
    descrizioneGenerale: quote.descrizioneGenerale,
    capitoli: quote.capitoli,
    sconto: quote.sconto,
    condizioniPagamento: quote.condizioniPagamento,
    subtotale: quote.subtotale.toFixed(2),
    ivaPercentuale: quote.ivaPercentuale.toFixed(3),
    ivaValore: quote.ivaValore.toFixed(2),
    totale: quote.totale.toFixed(2),
    note: quote.note,
    capitolatoPro: !!(profile?.subscriptionStatus === "active" && pianoPagante(profile?.subscriptionPlan)),
    templateId: p.templateId,
    promptTokens: quote.usage.promptTokens,
    completionTokens: quote.usage.completionTokens,
    totalTokens: quote.usage.totalTokens,
    modelUsed: quote.usage.model,
    apiCost: quote.usage.apiCost,
    original: quote.original,
    engineContext: quote.context,
  };
}

// ── Exported API ────────────────────────────────────────────────────────────────

/**
 * Calls the engine and returns quote data WITHOUT saving to the DB.
 * Use this for the WhatsApp preview-first flow.
 */
export async function buildQuoteFromAI({
  userId,
  rawInput,
  log,
  templateId,
  clientData,
  imageDataUrls,
  channel = "whatsapp",
}: {
  userId: string;
  rawInput: string;
  log: Logger;
  templateId?: string;
  clientData?: { nome: string; indirizzo: string };
  imageDataUrls?: string[];
  channel?: Extract<EngineChannel, "whatsapp" | "assistant">;
}): Promise<PendingQuoteData> {
  // If client data is pre-filled, prepend it to the user message
  const clientPrefix = clientData?.nome
    ? `Cliente: ${clientData.nome}${clientData.indirizzo ? `, ${clientData.indirizzo}` : ""}.\n\n`
    : "";
  const [quote, profile] = await Promise.all([
    generateQuote({ userId, channel, rawInput, userMessage: `${clientPrefix}${rawInput}`, imageDataUrls, client: clientData?.nome ? clientData : null, templateId, log }),
    loadProfile(userId),
  ]);
  return toPending(quote, { rawInput, templateId, clientData: clientData?.nome ? clientData : quote.cliente, profile });
}

/**
 * Regenerates a quote by applying a natural-language correction to the current pending data.
 * Returns updated PendingQuoteData WITHOUT saving to DB. Le voci che la correzione non tocca
 * tengono il prezzo e la fonte che avevano; un prezzo cambiato l'ha chiesto l'impresa.
 */
export async function regenerateWithCorrection({
  userId,
  current,
  correction,
  log,
}: {
  userId: string;
  current: PendingQuoteData;
  correction: string;
  log: Logger;
}): Promise<PendingQuoteData> {
  const [quote, profile] = await Promise.all([
    generateQuote({
      userId, channel: "whatsapp", rawInput: current.rawInput, client: current.clientData, templateId: current.templateId, log,
      correction: {
        instruction: correction,
        current: {
          titoloRiga1: current.titoloPreventivoRiga1,
          titoloRiga2: current.titoloPreventivoRiga2,
          cliente: { nome: current.clientData?.nome ?? "", indirizzo: current.clientData?.indirizzo ?? "" },
          descrizioneGenerale: current.descrizioneGenerale,
          capitoli: current.capitoli,
          original: current.original ?? null,
          scontoPercentuale: current.sconto?.percentuale ?? 0,
          ivaPercentuale: Number(current.ivaPercentuale) || 0,
          condizioniPagamento: current.condizioniPagamento,
          note: current.note,
        },
      },
    }),
    loadProfile(userId),
  ]);
  // Gli altri dati del cliente (email, telefono, codice fiscale) restano: il modello vede solo nome e indirizzo.
  const clientData: QuoteClientData = { ...current.clientData, nome: quote.cliente.nome || current.clientData?.nome || "", indirizzo: quote.cliente.indirizzo || current.clientData?.indirizzo || "" };
  return toPending(quote, { rawInput: current.rawInput, templateId: current.templateId, clientData, numeroPreventivoData: current.numeroPreventivoData, profile });
}

/**
 * Saves a PendingQuoteData to the database and returns the saved row.
 */
export async function saveQuoteToDb({
  userId,
  data,
  source,
  templateId,
}: {
  userId: string;
  data: PendingQuoteData;
  source: string;
  templateId?: string;
}): Promise<typeof quotesTable.$inferSelect> {
  const resolvedTemplateId = templateId ?? data.templateId ?? "standard";

  const quote = await db.transaction(async (tx) => {
    // Row lock the user's business profile record
    await tx.execute(sql`SELECT user_id FROM ${businessProfilesTable} WHERE user_id = ${userId} FOR UPDATE`);

    let numeroPreventivoData = data.numeroPreventivoData;
    if (!numeroPreventivoData) {
      const year = new Date().getFullYear();
      const [countResult] = await tx
        .select({ count: count() })
        .from(quotesTable)
        .where(eq(quotesTable.userId, userId));
      const quoteCount = Number(countResult?.count ?? 0);
      const nextNumber = quoteCount + 1;
      const today = new Date();
      const dd = String(today.getDate()).padStart(2, "0");
      const mm = String(today.getMonth() + 1).padStart(2, "0");
      numeroPreventivoData = `No. ${nextNumber}.${year} - ${dd}/${mm}/${year}`;
    }

    const [q] = await tx.insert(quotesTable).values({
      userId,
      rawInput: data.rawInput,
      clientData: data.clientData,
      companySnapshot: data.companySnapshot,
      descrizioneGenerale: data.descrizioneGenerale,
      items: [],
      capitoli: data.capitoli,
      sconto: data.sconto,
      condizioniPagamento: data.condizioniPagamento,
      capitolatoPro: data.capitolatoPro,
      titoloPreventivoRiga1: data.titoloPreventivoRiga1,
      titoloPreventivoRiga2: data.titoloPreventivoRiga2,
      numeroPreventivoData,
      subtotale: data.subtotale,
      ivaPercentuale: data.ivaPercentuale,
      ivaValore: data.ivaValore,
      totale: data.totale,
      note: data.note,
      status: "draft",
      source,
      templateId: resolvedTemplateId,
      promptTokens: data.promptTokens,
      completionTokens: data.completionTokens,
      totalTokens: data.totalTokens,
      modelUsed: data.modelUsed,
      apiCost: data.apiCost !== undefined ? data.apiCost.toFixed(6) : null,
    }).returning();

    if (!q) {
      throw new Error("Failed to insert quote");
    }

    // Avvia la prova se non è già partita (crea la riga del profilo se manca).
    await avviaProvaSeServe(tx, userId);

    return q;
  });

  await linkQuoteToClient(quote);
  // DATI-1: quello che ha proposto il motore, prima che l'impresa lo tocchi (WhatsApp, assistente).
  // Un'anteprima nata prima di MOTORE-1 non ha le fonti: vale la regola di DATI-1.
  await saveAiOriginal({ quoteId: quote.id, userId, kind: "ia", channel: source, model: data.modelUsed ?? null, context: data.engineContext, capitoli: data.original ?? data.capitoli });

  return quote;
}
