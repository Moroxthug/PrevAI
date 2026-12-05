// STRUMENTI-1: i calcolatori gratuiti di /strumenti/. Solo testi e
// collegamenti: i calcoli sono in lib/strumenti-calcoli.ts, i moduli in
// components/strumenti/. Usato dalla pagina, dal prerender (title, meta,
// JSON-LD) e dalla sitemap, quindi niente import da React qui.

export type StrumentoSlug =
  | "calcolo-pittura-pareti"
  | "calcolo-piastrelle"
  | "calcolo-iva-lavori-edili"
  | "calcolo-ricarico-margine"
  | "calcolo-massetto";

export interface Faq {
  domanda: string;
  risposta: string;
}

export interface Strumento {
  slug: StrumentoSlug;
  /** nome breve per le schede e il menu */
  nome: string;
  h1: string;
  /** <title> senza il suffisso " | prevai" */
  seoTitle: string;
  metaDescription: string;
  /** testo sotto il titolo */
  intro: string;
  /** una riga per la scheda dell'indice */
  scheda: string;
  /** le formule, una per riga, mostrate sotto il calcolatore */
  formule: string[];
  faq: Faq[];
  /** articoli del blog collegati; il titolo è copiato qui per non caricare blog-index nella pagina (il prerender controlla che coincida) */
  guide: ReadonlyArray<{ slug: string; titolo: string }>;
  /** settore del generatore di preventivi collegato (/preventivi/:slug/) */
  settore: { slug: string; nome: string };
  updatedAt: string;
}

export const STRUMENTI: readonly Strumento[] = [
  {
    slug: "calcolo-pittura-pareti",
    nome: "Pittura e mq pareti",
    h1: "Calcolo mq pareti e pittura necessaria",
    seoTitle: "Calcolo mq pareti e litri di pittura: calcolatore gratis",
    metaDescription: "Calcola gratis i mq da pitturare di ogni stanza, i litri di pittura e i secchi da comprare. Con soffitto, porte e finestre detratte o vuoto per pieno.",
    intro: "Inserisci le stanze con le misure interne: il calcolatore somma pareti e soffitti, detrae porte e finestre con la regola che scegli e ti dice quanti litri e quanti secchi servono.",
    scheda: "Mq da tinteggiare stanza per stanza, litri di pittura e secchi da comprare.",
    formule: [
      "Pareti = 2 × (lunghezza + larghezza) × altezza",
      "Soffitto = lunghezza × larghezza",
      "Mq = pareti + soffitti − aperture detratte",
      "Litri = mq × numero di mani ÷ resa (mq/l)",
    ],
    faq: [
      {
        domanda: "Si tolgono porte e finestre dai mq da pitturare?",
        risposta: "Dipende dalla regola che si dichiara nel preventivo. Molti prezzari regionali misurano vuoto per pieno e detraggono solo le aperture oltre 4 mq; altri imbianchini detraggono tutto e contano a parte le spallette. Il calcolatore permette entrambe le scelte.",
      },
      {
        domanda: "Quanti mq si fanno con un litro di pittura?",
        risposta: "La resa è sulla scheda tecnica del prodotto: per le idropitture lavabili su fondo preparato di solito 8–12 mq per litro per mano. Su muri nuovi o molto assorbenti la resa scende, per questo conviene aggiungere un 10–15% di scorta.",
      },
      {
        domanda: "Quante mani di pittura servono?",
        risposta: "Di norma due mani su un fondo già pitturato dello stesso colore; tre se si cambia molto colore o se il fondo è nuovo, dopo il fissativo.",
      },
    ],
    guide: [
      { slug: "come-calcolare-mq-pareti-da-pitturare", titolo: "Come calcolare i metri quadri delle pareti da pitturare (e quanta pittura serve)" },
      { slug: "quanto-costa-tinteggiatura-appartamento", titolo: "Quanto costa tinteggiare un appartamento: guida ai prezzi" },
      { slug: "tipi-pittura-pareti-quale-scegliere", titolo: "Tipi di pittura per pareti: quale scegliere per ogni ambiente" },
      { slug: "fac-simile-preventivo-tinteggiatura", titolo: "Fac simile preventivo tinteggiatura e pitturazione interna" },
    ],
    settore: { slug: "imbianchino", nome: "imbianchini" },
    updatedAt: "2026-12-04",
  },
  {
    slug: "calcolo-piastrelle",
    nome: "Piastrelle e scatole",
    h1: "Calcolo piastrelle: quante scatole servono",
    seoTitle: "Calcolo piastrelle e scatole con sfrido: calcolatore gratis",
    metaDescription: "Quante piastrelle comprare? Calcola gratis scatole, sfrido per tipo di posa, sacchi di colla e costo del materiale per pavimenti e rivestimenti.",
    intro: "Inserisci la superficie, il tipo di posa e quanti mq contiene una scatola: il calcolatore aggiunge lo sfrido, arrotonda le scatole per eccesso e stima la colla.",
    scheda: "Scatole da comprare con lo sfrido giusto per la posa, colla e costo del materiale.",
    formule: [
      "Mq con sfrido = superficie × (1 + sfrido %)",
      "Scatole = mq con sfrido ÷ mq per scatola, arrotondato per eccesso",
      "Colla (kg) = superficie × consumo in kg/mq",
    ],
    faq: [
      {
        domanda: "Quanto sfrido calcolare per le piastrelle?",
        risposta: "5–10% per una posa dritta in un ambiente regolare, 8–12% per la posa sfalsata, 12–15% in diagonale, 15–20% a spina di pesce o in ambienti con molti angoli. I grandi formati arrivano al 10–20% secondo i tagli.",
      },
      {
        domanda: "Perché tenere una scatola in più?",
        risposta: "Piastrelle di lotti diversi possono avere tonalità o calibro diversi. Una scatola dello stesso lotto conservata dopo la posa permette di sostituire un pezzo rotto senza differenze visibili.",
      },
      {
        domanda: "Quanta colla serve al mq?",
        risposta: "Dipende dal formato e dalla spatola: indicativamente 3–5 kg/mq per i formati medi, di più con la doppia spalmatura dei grandi formati. Il consumo esatto è sulla scheda tecnica dell'adesivo.",
      },
    ],
    guide: [
      { slug: "come-calcolare-piastrelle-necessarie", titolo: "Come calcolare quante piastrelle servono: mq, sfrido, scatole e colla" },
      { slug: "costo-posa-piastrelle-bagno-cucina", titolo: "Costo posa piastrelle bagno e cucina 2026: guida ai prezzi" },
      { slug: "gres-porcellanato-quale-scegliere", titolo: "Gres porcellanato: come scegliere il formato giusto e leggere il preventivo" },
      { slug: "preventivo-piastrellista", titolo: "Come fare un preventivo da piastrellista: guida completa con prezzi 2026" },
    ],
    settore: { slug: "piastrellista", nome: "piastrellisti" },
    updatedAt: "2026-12-04",
  },
  {
    slug: "calcolo-iva-lavori-edili",
    nome: "IVA lavori edili",
    h1: "Calcolo IVA lavori edili: 10%, 22%, 4% e beni significativi",
    seoTitle: "Calcolo IVA lavori edili con beni significativi: gratis",
    metaDescription: "Calcola l'IVA di un lavoro edile: 10% sulle manutenzioni con la regola dei beni significativi, 22%, 4%, reverse charge e regime forfettario. Gratis, con le diciture.",
    intro: "Scegli il tipo di intervento e inserisci l'imponibile. Per le manutenzioni su abitazioni indica anche il valore dei beni significativi (infissi, caldaie, sanitari…): il calcolatore divide la base tra 10% e 22% come chiede la norma.",
    scheda: "Aliquota giusta per il tipo di intervento, con il calcolo dei beni significativi.",
    formule: [
      "Manutenzione: eccedenza al 22% = beni significativi − (totale − beni significativi), se positiva",
      "Base al 10% = totale − eccedenza",
      "Ristrutturazione, restauro e risanamento: 10% su tutto",
      "Subappalto edile tra imprese: inversione contabile, senza IVA",
    ],
    faq: [
      {
        domanda: "Quali sono i beni significativi?",
        risposta: "Quelli elencati dal D.M. 29/12/1999: ascensori e montacarichi, infissi esterni e interni, caldaie, videocitofoni, apparecchiature di condizionamento e riciclo dell'aria, sanitari e rubinetteria da bagno, impianti di sicurezza.",
      },
      {
        domanda: "Quando l'IVA sui lavori in casa è al 10%?",
        risposta: "Sulla manutenzione ordinaria e straordinaria di abitazioni private, con il limite dei beni significativi, e su restauro, risanamento conservativo e ristrutturazione edilizia, dove il 10% vale anche sui beni finiti forniti. Su negozi, uffici e capannoni l'aliquota è il 22%.",
      },
      {
        domanda: "Il calcolatore sostituisce il commercialista?",
        risposta: "No. Applica le regole generali a un caso che descrivi tu: la qualificazione dell'intervento (manutenzione o ristrutturazione) e la natura dell'immobile vanno verificate caso per caso, soprattutto per le pratiche con detrazioni.",
      },
    ],
    guide: [
      { slug: "iva-lavori-edili", titolo: "IVA sui lavori edili nel 2026: quando è al 4%, al 10% o al 22% (e il reverse charge)" },
      { slug: "bonus-edilizi-2026-guida-artigiani", titolo: "Bonus edilizi 2026: guida per artigiani e clienti su detrazioni e incentivi" },
      { slug: "fatturazione-elettronica-artigiani-guida", titolo: "Fatturazione elettronica per artigiani 2026: guida pratica" },
      { slug: "bonifico-parlante-ritenuta-artigiani", titolo: "Bonifico parlante e ritenuta dell'11%: cosa deve sapere l'artigiano" },
    ],
    settore: { slug: "edilizia", nome: "imprese edili" },
    updatedAt: "2026-12-04",
  },
  {
    slug: "calcolo-ricarico-margine",
    nome: "Ricarico e margine",
    h1: "Calcolo ricarico e margine: il prezzo giusto da un costo",
    seoTitle: "Calcolo ricarico e margine per artigiani: calcolatore gratis",
    metaDescription: "Dal costo al prezzo di vendita: calcola gratis ricarico, margine e utile. Scopri perché un ricarico del 25% dà solo il 20% di margine.",
    intro: "Parti dal costo di un materiale o di una lavorazione e scegli cosa conosci: il ricarico che applichi, il margine che vuoi ottenere o il prezzo a cui vendi. Il calcolatore trova gli altri due valori.",
    scheda: "Dal costo al prezzo: ricarico, margine e utile senza confonderli.",
    formule: [
      "Prezzo con ricarico = costo × (1 + ricarico)",
      "Prezzo per un margine = costo ÷ (1 − margine)",
      "Margine = (prezzo − costo) ÷ prezzo",
      "Ricarico = (prezzo − costo) ÷ costo",
    ],
    faq: [
      {
        domanda: "Qual è la differenza tra ricarico e margine?",
        risposta: "Il ricarico è la percentuale aggiunta al costo; il margine è la percentuale del prezzo di vendita che resta. Con un costo di 100 € e un ricarico del 25% vendi a 125 €: l'utile è 25 €, cioè il 20% del prezzo.",
      },
      {
        domanda: "Che ricarico applicare sui materiali?",
        risposta: "Non esiste una percentuale giusta per tutti: dipende da quanto tempo costa gestire il materiale (ordini, ritiri, resi, garanzia) e da quanto il cliente può confrontare il prezzo. Il calcolatore serve a vedere che margine resta davvero.",
      },
      {
        domanda: "Il prezzo calcolato comprende l'IVA?",
        risposta: "No, ricarico e margine si calcolano sempre su importi senza IVA. L'IVA si aggiunge dopo, con l'aliquota del tipo di lavoro.",
      },
    ],
    guide: [
      { slug: "ricarico-margine-artigiano", titolo: "Ricarico e margine per artigiani: come calcolarli sui materiali e sulla manodopera" },
      { slug: "quanto-chiedere-all-ora-artigiano", titolo: "Quanto chiedere all'ora: come calcolare la tariffa oraria di un artigiano" },
      { slug: "come-fare-prezzo-lavori", titolo: "Come fissare il prezzo giusto per i tuoi lavori senza svendere" },
      { slug: "errori-preventivi-artigiani", titolo: "I 5 errori più comuni nei preventivi degli artigiani (e come evitarli)" },
    ],
    settore: { slug: "edilizia", nome: "imprese edili" },
    updatedAt: "2026-12-04",
  },
  {
    slug: "calcolo-massetto",
    nome: "Massetto e sacchi",
    h1: "Calcolo massetto: volume, sacchi e costo",
    seoTitle: "Calcolo massetto: volume e sacchi necessari, gratis",
    metaDescription: "Calcola gratis il volume di un massetto, i kg e i sacchi di premiscelato da ordinare e una stima del costo posato. Con i tempi di asciugatura indicativi.",
    intro: "Inserisci superficie e spessore e il consumo del prodotto dalla scheda tecnica: il calcolatore restituisce i metri cubi, i kg, i sacchi da ordinare e una stima del costo se indichi un prezzo al mq.",
    scheda: "Metri cubi, kg e sacchi di premiscelato per superficie e spessore.",
    formule: [
      "Volume (m³) = superficie × spessore in metri",
      "Prodotto (kg) = superficie × spessore in cm × consumo (kg/mq per cm)",
      "Sacchi = kg ÷ peso del sacco, arrotondato per eccesso",
    ],
    faq: [
      {
        domanda: "Quanti sacchi di massetto servono al mq?",
        risposta: "Con un premiscelato da circa 20 kg/mq per centimetro, 1 mq da 5 cm richiede 100 kg, cioè 4 sacchi da 25 kg. Il consumo cambia da prodotto a prodotto: gli alleggeriti pesano molto meno, quindi leggi sempre la scheda tecnica.",
      },
      {
        domanda: "Quanto tempo deve asciugare un massetto?",
        risposta: "Per un massetto in sabbia e cemento tradizionale la regola di cantiere è circa una settimana per centimetro in buone condizioni. Prima del parquet si misura l'umidità residua con l'igrometro a carburo. I premiscelati rapidi accorciano molto i tempi.",
      },
      {
        domanda: "Che spessore deve avere un massetto?",
        risposta: "Un massetto aderente può essere sottile, uno galleggiante su isolante o impianti di solito non scende sotto 4–5 cm; quello sopra i pannelli radianti segue le indicazioni del sistema. Lo spessore lo decide il progetto o il produttore del sistema, non il calcolatore.",
      },
    ],
    guide: [
      { slug: "quanto-costa-massetto", titolo: "Quanto costa fare un massetto nel 2026: sabbia e cemento, alleggerito e autolivellante" },
      { slug: "quanto-costa-riscaldamento-a-pavimento", titolo: "Quanto costa il riscaldamento a pavimento nel 2026: prezzi al mq e voci del preventivo" },
      { slug: "prezzi-posa-pavimento-gres-parquet", titolo: "Prezzi posa pavimento 2026: gres, parquet e laminato a confronto" },
      { slug: "computo-metrico-estimativo", titolo: "Computo metrico estimativo: cos'è, come si fa e in cosa è diverso dal preventivo" },
    ],
    settore: { slug: "pavimentista", nome: "pavimentisti" },
    updatedAt: "2026-12-04",
  },
];

export const STRUMENTI_INDEX_SEO = {
  title: "Strumenti gratuiti per preventivi edili e artigiani | prevai",
  description: "Calcolatori gratuiti per chi fa preventivi: mq e pittura, piastrelle e scatole, IVA dei lavori edili con i beni significativi, ricarico e margine, massetto.",
} as const;

export function trovaStrumento(slug: string | undefined): Strumento | undefined {
  return STRUMENTI.find((s) => s.slug === slug?.replace(/\/$/, ""));
}
