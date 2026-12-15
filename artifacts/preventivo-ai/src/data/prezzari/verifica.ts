// Regola di PREZZARIO-1: un prezzo senza fonte completa non va online.
// Usata dal build (scripts/verifica-prezzari.ts) e dai test.
import type { FontePrezzario, Lavorazione, RegioneImportata, ValoriImportati } from "./tipi.ts";

/** Licenze che permettono di ripubblicare i valori, anche a fini commerciali. */
const LICENZE_RIUSO = ["CC BY 4.0", "CC0 1.0", "IODL 2.0"];

const REGIONI: RegioneImportata[] = ["toscana", "puglia"];

/** Elenco dei problemi trovati. Vuoto = si può pubblicare. */
export function problemiPrezzari(
  fonti: Record<RegioneImportata, FontePrezzario>,
  lavorazioni: Lavorazione[],
  valori: ValoriImportati,
): string[] {
  const problemi: string[] = [];

  for (const regione of REGIONI) {
    const f = fonti[regione];
    if (!f) {
      problemi.push(`${regione}: manca la fonte`);
      continue;
    }
    for (const campo of ["regione", "ente", "atto", "validita", "licenza", "licenzaUrl", "url", "attribuzione", "forbice"] as const) {
      if (!f[campo]?.trim()) problemi.push(`${regione}: fonte senza ${campo}`);
    }
    if (!LICENZE_RIUSO.includes(f.licenza)) problemi.push(`${regione}: la licenza "${f.licenza}" non permette il riuso`);
    if (!/^https:\/\//.test(f.url)) problemi.push(`${regione}: link alla fonte non valido`);
    if (!(f.speseGenerali > 0 && f.utile > 0)) problemi.push(`${regione}: mancano spese generali o utile`);
    if (!valori.file[regione]?.length || valori.file[regione].some((x) => !/^[0-9a-f]{64}$/.test(x.sha256))) {
      problemi.push(`${regione}: file ufficiale di origine non registrato`);
    }
  }

  const perChiave = new Map<string, ValoriImportati["voci"][number]>();
  for (const v of valori.voci) {
    const chiave = `${v.regione}:${v.codice.replace(/^TOS\d\d_/, "")}`;
    if (perChiave.has(chiave)) problemi.push(`${chiave}: voce doppia`);
    perChiave.set(chiave, v);
    if (!v.codice || !v.voce || !v.articolo) problemi.push(`${chiave}: manca il codice o il testo ufficiale`);
    if (!(v.min > 0 && v.max >= v.min)) problemi.push(`${chiave}: prezzo non valido`);
    if (typeof v.utileCompreso !== "boolean") problemi.push(`${chiave}: non si sa se il prezzo comprende l'utile`);
  }

  const id = new Set<string>();
  const usate = new Set<string>();
  for (const l of lavorazioni) {
    if (id.has(l.id)) problemi.push(`${l.id}: lavorazione doppia`);
    id.add(l.id);
    let conPrezzo = 0;
    for (const regione of REGIONI) {
      const v = l.regioni[regione];
      if (!v) {
        problemi.push(`${l.id}: ${regione} senza voci e senza motivo`);
        continue;
      }
      if (!("codici" in v)) continue;
      conPrezzo++;
      if (!v.codici.length) problemi.push(`${l.id}: ${regione} con elenco di codici vuoto`);
      for (const codice of v.codici) {
        const chiave = `${regione}:${codice}`;
        usate.add(chiave);
        const valore = perChiave.get(chiave);
        if (!valore) problemi.push(`${l.id}: ${chiave} non è tra i valori importati`);
        else {
          if (valore.um !== l.um) problemi.push(`${l.id}: ${chiave} è in ${valore.um}, non in ${l.um}`);
          if (!valore.utileCompreso && !/utile/.test(l.nota ?? "")) problemi.push(`${l.id}: ${chiave} è senza utile e la nota non lo dice`);
        }
      }
    }
    if (!conPrezzo) problemi.push(`${l.id}: nessuna regione ha un prezzo`);
  }
  for (const chiave of perChiave.keys()) {
    if (!usate.has(chiave)) problemi.push(`${chiave}: valore importato ma non usato, rilancia l'import`);
  }
  return problemi;
}
