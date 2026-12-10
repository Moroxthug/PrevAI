// FUNNEL-1 (riga 82, docs/FUNNEL-PLAN.md): ogni articolo del blog parla a un
// pubblico — i clienti finali (chi deve far fare un lavoro) o le imprese (chi
// usa PrevAI) — e chiude con l'invito giusto per quel pubblico.

/**
 * Inoltro delle richieste dei clienti alle imprese (FUNNEL-2/3). Resta spento
 * finché il titolare non approva il testo privacy e il consenso (decisione D27):
 * fino ad allora nessun invito porta a /richiedi-preventivo/.
 */
export const RICHIESTE_CLIENTI_ATTIVE = false;

export type Pubblico = "clienti" | "imprese";

/** Articoli per i clienti finali fuori dalla categoria Prezzi (scelti a mano, 2026-12-10). */
const PER_CLIENTI = new Set([
  "come-capire-preventivo-gonfiato",
  "domande-da-fare-prima-firmare-preventivo",
  "differenza-preventivo-contratto-appalto",
  "red-flag-preventivi-idraulici-elettricisti",
  "come-confrontare-preventivi-ristrutturazione",
  "lavori-casa-senza-permessi-rischi",
  "acconti-pagamenti-lavori-casa-guida",
  "garanzia-lavori-artigiani-diritti",
  "geometra-quando-serve-lavori-casa",
  "tipi-pittura-pareti-quale-scegliere",
  "materiali-ristrutturazione-bagno-guida",
  "gres-porcellanato-quale-scegliere",
  "ristrutturare-casa-milano",
  "ristrutturare-casa-roma",
  "ristrutturare-casa-napoli",
  "ristrutturare-casa-torino",
]);

/** Esposto per il test: ogni slug della lista deve esistere nel blog. */
export const ARTICOLI_PER_CLIENTI: ReadonlySet<string> = PER_CLIENTI;

/** "Prezzi" = quanto costa un lavoro: lo cerca chi lo deve far fare. Il resto parla alle imprese. */
export function pubblicoArticolo(slug: string, category: string): Pubblico {
  return category === "Prezzi" || PER_CLIENTI.has(slug) ? "clienti" : "imprese";
}

export interface InvitoClienti {
  titolo: string;
  testo: string;
  primario: { href: string; label: string };
  /** Sempre presente: chi legge può essere anche un artigiano. */
  imprese: { href: string; label: string };
}

const GUIDA_CONFRONTO = "come-confrontare-preventivi-ristrutturazione";
const GUIDA_GONFIATO = "come-capire-preventivo-gonfiato";

/** L'invito in fondo agli articoli per i clienti finali. `settore` = primo mestiere dell'articolo, se c'è. */
export function invitoClienti(slug: string, settore?: string): InvitoClienti {
  const imprese = { href: "/sign-up/", label: "Sei un'impresa? Prova PrevAI gratis" };
  if (RICHIESTE_CLIENTI_ATTIVE) {
    return {
      titolo: "Devi far fare questo lavoro?",
      testo: "Descrivi il lavoro in due minuti: lo mandiamo a un massimo di 3 imprese della tua zona che usano PrevAI. Gratis e senza impegno.",
      primario: {
        href: settore ? `/richiedi-preventivo/?lavoro=${encodeURIComponent(settore)}` : "/richiedi-preventivo/",
        label: "Ricevi fino a 3 preventivi",
      },
      imprese,
    };
  }
  const guida = slug === GUIDA_CONFRONTO ? GUIDA_GONFIATO : GUIDA_CONFRONTO;
  return {
    titolo: "Devi far fare questo lavoro?",
    testo: "Prima di firmare, controlla il preventivo: cosa deve contenere, come confrontarne due o tre e quanto dare di acconto.",
    primario: {
      href: `/blog/${guida}/`,
      label: guida === GUIDA_CONFRONTO ? "Come confrontare i preventivi" : "Come capire se un preventivo è gonfiato",
    },
    imprese,
  };
}
