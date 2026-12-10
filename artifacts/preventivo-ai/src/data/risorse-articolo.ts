// SEO-BASE-1 (riga 70): per ogni articolo del blog, i calcolatori di /strumenti/
// e il modello Word gratuiti che servono a chi lo legge. Il blog porta il 90%
// delle impressioni: questi link spostano quel traffico verso le pagine che
// altri siti possono citare (docs/AUTORITA-NAZIONALE-PLAN.md §10).
//
// Regole, in ordine:
//   - calcolatore: l'articolo è tra le sue `guide` (scelta a mano in strumenti.ts),
//     altrimenti il settore del calcolatore è tra i `relatedSectors` dell'articolo;
//   - modello Word: il modello indica questo articolo, altrimenti il suo settore
//     è tra i `relatedSectors` (il modello "generico" solo se indica l'articolo).
// Al massimo 2 calcolatori e 1 modello, per non coprire l'articolo di box.

import { STRUMENTI } from "./strumenti";
import { MODELLI_WORD } from "./modelli-word";

export interface RisorsaArticolo {
  href: string;
  titolo: string;
  /** "Calcolatore" o "Modello Word" */
  tipo: string;
}

const MAX_CALCOLATORI = 2;

export function risorsePerArticolo(slug: string, relatedSectors: readonly string[]): RisorsaArticolo[] {
  const perGuida = STRUMENTI.filter((s) => s.guide.some((g) => g.slug === slug));
  const perSettore = STRUMENTI.filter(
    (s) => !perGuida.includes(s) && relatedSectors.includes(s.settore.slug),
  );
  const calcolatori = [...perGuida, ...perSettore].slice(0, MAX_CALCOLATORI).map((s) => ({
    href: `/strumenti/${s.slug}/`,
    titolo: s.h1,
    tipo: "Calcolatore gratuito",
  }));

  const modello =
    MODELLI_WORD.find((m) => m.articolo === slug) ??
    MODELLI_WORD.find((m) => m.slug !== "generico" && relatedSectors.includes(m.settore));
  const modelli = modello
    ? [{ href: "/preventivi/modello-word/#modelli", titolo: `${modello.titolo} (Word, gratis)`, tipo: "Modello da scaricare" }]
    : [];

  return [...calcolatori, ...modelli];
}
