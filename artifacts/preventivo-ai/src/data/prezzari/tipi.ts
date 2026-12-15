// Prezzari regionali (PREZZARIO-1). Tre file, tre responsabilità:
//   - fonti.ts            da quale edizione ufficiale arrivano i numeri, con quale atto e licenza;
//   - corrispondenze.ts   quali voci ufficiali descrivono ogni lavorazione (scritto a mano);
//   - valori.json         testi e prezzi copiati dai file ufficiali da scripts/importa-prezzari.ts.
// Nessun prezzo si scrive a mano: se un numero non è nel file della regione, non esiste.

export type RegioneImportata = "toscana" | "puglia";

export interface FontePrezzario {
  regione: string;
  edizione: number;
  ente: string;
  atto: string;
  validita: string;
  licenza: string;
  licenzaUrl: string;
  /** Pagina ufficiale del dataset, da linkare accanto ai valori. */
  url: string;
  /** Testo di attribuzione chiesto dalla licenza. */
  attribuzione: string;
  speseGenerali: number;
  utile: number;
  /** Cosa rappresentano minimo e massimo. */
  forbice: string;
}

export type UnitaMisura = "m²" | "m³" | "m" | "cad";

export type Mestiere =
  | "demolizioni"
  | "murature"
  | "intonaci"
  | "pitture"
  | "pavimenti"
  | "isolamento"
  | "coperture"
  | "elettrico"
  | "idraulica"
  | "climatizzazione"
  | "infissi"
  | "scavi-ponteggi"
  | "verde";

/** Perché in quella regione non mostriamo un prezzo. Si scrive in pagina, senza stime. */
export type MotivoAssenza =
  /** Cercata nel prezzario, nessuna voce trovata che descriva questo lavoro. */
  | "nessuna-voce"
  /** C'è una voce simile, ma misurata in un'altra unità. */
  | "unita-diversa"
  /** C'è una voce simile, ma comprende altro: solo la posa, solo i pezzi, un altro materiale o spessore. */
  | "contenuto-diverso";

export type VociRegione = { codici: string[] } | { assente: MotivoAssenza };

export interface Lavorazione {
  id: string;
  nome: string;
  mestiere: Mestiere;
  um: UnitaMisura;
  regioni: Record<RegioneImportata, VociRegione>;
  /**
   * Differenza di contenuto tra le voci. Se c'è, i prezzi si mostrano
   * affiancati solo insieme a questa nota, mai come confronto secco.
   */
  nota?: string;
}

export interface ValoreUfficiale {
  regione: RegioneImportata;
  codice: string;
  /** Testo originale della voce, copiato dal file ufficiale. */
  voce: string;
  /** Testo originale dell'articolo (la variante). */
  articolo: string;
  um: UnitaMisura;
  /** Prezzo in euro, IVA esclusa, come lo pubblica la regione. */
  min: number;
  max: number;
  /** Falso per le voci di sicurezza (ponteggi): solo spese generali, senza utile. */
  utileCompreso: boolean;
  /** Stessa voce, stesso testo, nell'edizione dell'anno prima. Manca se la voce è nuova o riscritta. */
  precedente?: { edizione: number; min: number; max: number };
  /** Solo dove il prezzario ha sezioni provinciali. */
  province?: Record<string, number>;
}

export interface FileUfficiale {
  nome: string;
  sha256: string;
}

export interface ValoriImportati {
  file: Record<RegioneImportata, FileUfficiale[]>;
  voci: ValoreUfficiale[];
}
