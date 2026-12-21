// MOTORE-1 — la forma obbligata della risposta del modello.
//
// Il modello scrive voci, quantità, la sua stima del prezzo e la riga di riferimento che cita.
// Subtotali, IVA, totale e numero del preventivo non li scrive più: li calcola il server, e ogni
// numero in meno nella risposta è un errore in meno e meno attesa.
// Dove il fornitore lo permette lo schema è imposto (response_format json_schema, strict); negli
// altri casi (foto) si chiede JSON e basta, e parseAiQuote accetta anche la forma di prima.

export const QUOTE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["titolo_riga1", "titolo_riga2", "cliente", "descrizione_generale", "capitoli", "sconto_percentuale", "iva_percentuale", "condizioni_pagamento", "note"],
  properties: {
    titolo_riga1: { type: "string" },
    titolo_riga2: { type: "string" },
    cliente: { type: "object", additionalProperties: false, required: ["nome", "indirizzo"], properties: { nome: { type: "string" }, indirizzo: { type: "string" } } },
    descrizione_generale: { type: "string" },
    capitoli: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["lettera", "titolo", "osservazione", "voci"],
        properties: {
          lettera: { type: "string" },
          titolo: { type: "string" },
          osservazione: { type: "string" },
          voci: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["descrizione", "um", "quantita", "prezzo_unitario", "rif"],
              properties: {
                descrizione: { type: "string" },
                um: { type: "string" },
                quantita: { type: "number" },
                prezzo_unitario: { type: "number" },
                rif: { type: ["string", "null"] },
              },
            },
          },
        },
      },
    },
    sconto_percentuale: { type: "number" },
    iva_percentuale: { type: "number" },
    condizioni_pagamento: { type: "array", items: { type: "string" } },
    note: { type: "string" },
  },
} as const;

type AiLine = { descrizione: string; um: string; quantita: number; prezzoUnitario: number; rif: string | null };
type AiChapter = { lettera: string; titolo: string; osservazione: string; voci: AiLine[] };
export type AiQuote = {
  titoloRiga1: string | null;
  titoloRiga2: string | null;
  cliente: { nome: string; indirizzo: string };
  descrizioneGenerale: string;
  capitoli: AiChapter[];
  scontoPercentuale: number;
  /** Quello che ha scritto il modello, se l'ha scritto: l'aliquota vera la decide il server. */
  ivaPercentuale: number | undefined;
  condizioniPagamento: string[] | null;
  note: string | null;
};

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Un numero anche quando arriva come testo all'italiana: "1.200,50" → 1200.5, "12,5" → 12.5, "€ 18" → 18. */
export function toNumber(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v !== "string") return 0;
  const s = v.replace(/[^\d.,-]/g, "");
  if (!s) return 0;
  const n = /^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) ? Number(s.replace(/\./g, "").replace(",", ".")) : /^-?\d+,\d+$/.test(s) ? Number(s.replace(",", ".")) : Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Legge la risposta del modello; null se non è un preventivo leggibile. Accetta la forma nuova e
 * quella di prima (sconto come oggetto, "totale" per voce), i numeri scritti come testo e il JSON
 * dentro un blocco ```.
 */
export function parseAiQuote(content: string): AiQuote | null {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  let raw: unknown;
  try {
    raw = JSON.parse(cleaned);
  } catch {
    // Qualche modello mette una frase prima o dopo: si prova col primo oggetto intero.
    const start = cleaned.indexOf("{"), end = cleaned.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    try { raw = JSON.parse(cleaned.slice(start, end + 1)); } catch { return null; }
  }
  const d = obj(raw);
  if (!Array.isArray(d.capitoli)) return null;
  const capitoli: AiChapter[] = d.capitoli.map((c: unknown, i: number) => {
    const cap = obj(c);
    const voci: AiLine[] = (Array.isArray(cap.voci) ? cap.voci : []).map((v: unknown) => {
      const voce = obj(v);
      const rif = text(voce.rif);
      return { descrizione: text(voce.descrizione), um: text(voce.um), quantita: toNumber(voce.quantita), prezzoUnitario: toNumber(voce.prezzo_unitario ?? voce.prezzoUnitario), rif: rif && rif.toLowerCase() !== "null" ? rif : null };
    });
    return { lettera: text(cap.lettera) || String.fromCharCode(65 + (i % 26)), titolo: text(cap.titolo), osservazione: text(cap.osservazione), voci };
  });
  const cliente = obj(d.cliente);
  const sconto = d.sconto_percentuale ?? obj(d.sconto).percentuale;
  const condizioni = Array.isArray(d.condizioni_pagamento) ? d.condizioni_pagamento.map(text).filter(Boolean) : null;
  const iva = d.iva_percentuale;
  return {
    titoloRiga1: text(d.titolo_riga1) || null,
    titoloRiga2: text(d.titolo_riga2) || null,
    cliente: { nome: text(cliente.nome), indirizzo: text(cliente.indirizzo) },
    descrizioneGenerale: text(d.descrizione_generale),
    capitoli,
    scontoPercentuale: Math.min(100, Math.max(0, toNumber(sconto))),
    ivaPercentuale: iva === undefined || iva === null || iva === "" ? undefined : toNumber(iva),
    condizioniPagamento: condizioni,
    note: text(d.note) || null,
  };
}
