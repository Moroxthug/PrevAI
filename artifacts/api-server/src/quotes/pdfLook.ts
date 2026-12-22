// DOC-1 — quale disegno ha il PDF del preventivo: quello di sempre ("classico",
// quotes/pdf.ts) o il nuovo "sereno" (quotes/pdfSereno.ts).
//
// Il nuovo va in linea solo col sì del titolare (riga 91 di docs/PIANO-AZIONE.md):
// fino ad allora questa costante resta "classico" e in produzione non cambia niente.
// Per accenderlo per tutti basta cambiarla qui; QUOTE_PDF_LOOK nell'ambiente lo
// sceglie senza toccare il codice (prove in locale, staging, o per tornare indietro).
export type QuotePdfLook = "classico" | "sereno";

export const QUOTE_PDF_LOOK_LIVE: QuotePdfLook = "classico";

export function quotePdfLook(): QuotePdfLook {
  const env = process.env.QUOTE_PDF_LOOK;
  return env === "sereno" || env === "classico" ? env : QUOTE_PDF_LOOK_LIVE;
}
