// PREZZARIO-2: gli argomenti di /prezzi/<slug>/. Ogni pagina raccoglie le
// lavorazioni che si cercano insieme: una pagina per lavorazione ne avrebbe
// fatte 153, molte con un solo prezzo. Ogni lavorazione sta in una pagina sola
// (lo controlla scripts/verifica-prezzari.ts) e ha il suo indirizzo: /prezzi/<slug>/#<id>.
// Qui niente prezzi: arrivano da valori.json. Usato anche dalla sitemap.

import { FONTI_PREZZARI } from "./fonti.ts";

/** Il nome pubblico dell'archivio (decisione D22). */
export const NOME_ARCHIVIO = "Prezzi ufficiali dei lavori";
export const PREZZI_AGGIORNATI = "2026-12-15";

export const REGIONI_PREZZI = ["toscana", "puglia"] as const;

export interface PaginaPrezzi {
  slug: string;
  /** nome breve per elenchi e menu */
  nome: string;
  /** completa "Prezzi ufficiali …" nel titolo della pagina */
  diCosa: string;
  gruppo: string;
  /** cosa guardare quando si confrontano queste voci */
  testo: string;
  lavorazioni: string[];
  /** generatore di preventivi collegato (/preventivi/:slug/) */
  settore: string;
  /** calcolatore collegato (/strumenti/:slug/) */
  strumento?: { slug: string; nome: string };
}

const PIASTRELLE = { slug: "calcolo-piastrelle", nome: "Calcolo piastrelle" };
const PITTURA = { slug: "calcolo-pittura-pareti", nome: "Calcolo pittura e mq pareti" };
const MASSETTO = { slug: "calcolo-massetto", nome: "Calcolo massetto" };

export const PAGINE_PREZZI: readonly PaginaPrezzi[] = [
  {
    slug: "demolizione-pavimenti", nome: "Demolizione pavimenti", diCosa: "per demolire i pavimenti", gruppo: "Demolizioni e rimozioni", settore: "edilizia",
    testo: "La voce per le piastrelle comprende anche la malta sotto, fino a 5 cm. Il massetto è una voce a parte e si conta per ogni centimetro di spessore. Trasporto e smaltimento in discarica si aggiungono.",
    lavorazioni: ["demolizione-pavimento-piastrelle", "demolizione-massetto-cm", "rimozione-parquet", "rimozione-pavimento-pvc", "rimozione-battiscopa"],
  },
  {
    slug: "rimozione-rivestimenti-intonaco", nome: "Rimozione rivestimenti e intonaco", diCosa: "per togliere rivestimenti e intonaco", gruppo: "Demolizioni e rimozioni", settore: "muratore",
    testo: "Il prezzo dipende dal materiale e, per le piastrelle in Toscana, anche dall'altezza della parete. Il nuovo intonaco non è compreso.",
    lavorazioni: ["demolizione-rivestimento-piastrelle", "rimozione-intonaco", "rimozione-carta-da-parati"],
  },
  {
    slug: "demolizione-pareti-controsoffitti", nome: "Demolizione pareti e controsoffitti", diCosa: "per demolire pareti e controsoffitti", gruppo: "Demolizioni e rimozioni", settore: "edilizia",
    testo: "Cartongesso e mattoni forati si misurano al metro quadro, il calcestruzzo armato al metro cubo. Le voci riguardano pareti non portanti: per una parete portante serve il progetto di un tecnico.",
    lavorazioni: ["demolizione-tramezzo-forati", "demolizione-parete-cartongesso", "demolizione-controsoffitto", "demolizione-calcestruzzo-armato"],
  },
  {
    slug: "rimozione-sanitari", nome: "Rimozione sanitari", diCosa: "per togliere i sanitari", gruppo: "Demolizioni e rimozioni", settore: "idraulico",
    testo: "Le due regioni comprendono lavori diversi: la Puglia mette nel prezzo anche le opere murarie e idrauliche, la Toscana no. Anche per questo i prezzi pugliesi sono più alti.",
    lavorazioni: ["rimozione-vasca", "rimozione-piatto-doccia", "rimozione-wc", "rimozione-bidet", "rimozione-lavabo", "rimozione-lavello"],
  },
  {
    slug: "rimozione-infissi", nome: "Rimozione infissi", diCosa: "per togliere finestre e infissi", gruppo: "Demolizioni e rimozioni", settore: "serramentista",
    testo: "Il prezzo è al metro quadro e cambia tra legno e metallo. La posa dei nuovi infissi è una voce a parte.",
    lavorazioni: ["rimozione-infissi-legno", "rimozione-infissi-metallo"],
  },
  {
    slug: "rimozione-tegole-guaina", nome: "Rimozione tegole e guaina", diCosa: "per togliere tegole e guaina", gruppo: "Demolizioni e rimozioni", settore: "tetto",
    testo: "Per le tegole il prezzo copre lo smontaggio e l'accantonamento in quota: portare il materiale a terra si conta a parte.",
    lavorazioni: ["rimozione-manto-tegole", "rimozione-guaina"],
  },
  {
    slug: "tramezzi", nome: "Tramezzi in muratura", diCosa: "dei tramezzi in muratura", gruppo: "Pareti e controsoffitti", settore: "muratore",
    testo: "Il prezzo è della sola parete: intonaco e pittura sui due lati si aggiungono.",
    lavorazioni: ["tramezzo-forati-8", "parete-forati-12", "parete-mattoni-pieni", "tramezzo-calcestruzzo-cellulare"],
  },
  {
    slug: "pareti-cartongesso", nome: "Pareti in cartongesso", diCosa: "delle pareti in cartongesso", gruppo: "Pareti e controsoffitti", settore: "edilizia",
    testo: "Contano il numero di lastre per lato e la larghezza della struttura. Pittura e impianti dentro la parete si aggiungono.",
    lavorazioni: ["parete-cartongesso", "parete-cartongesso-doppia", "controparete-cartongesso"],
  },
  {
    slug: "controsoffitti", nome: "Controsoffitti", diCosa: "dei controsoffitti", gruppo: "Pareti e controsoffitti", settore: "edilizia",
    testo: "Due soluzioni: lastre di cartongesso fissate alla struttura, oppure pannelli modulari in fibra minerale appoggiati su un telaio a vista.",
    lavorazioni: ["controsoffitto-cartongesso", "controsoffitto-fibra-minerale"],
  },
  {
    slug: "intonaco-interno", nome: "Intonaco interno", diCosa: "dell'intonaco interno", gruppo: "Intonaci e pitture", settore: "muratore", strumento: PITTURA,
    testo: "Il grezzo è la base, il civile comprende anche la finitura liscia. Togliere l'intonaco vecchio è una voce a parte.",
    lavorazioni: ["intonaco-civile-interno", "intonaco-civile-soffitti", "intonaco-grezzo-interno", "intonaco-macchina", "intonaco-gesso", "rasatura-pareti"],
  },
  {
    slug: "intonaco-esterno", nome: "Intonaco esterno", diCosa: "dell'intonaco esterno", gruppo: "Intonaci e pitture", settore: "muratore",
    testo: "Il ponteggio non è compreso e per una facciata pesa molto: si conta con le sue voci.",
    lavorazioni: ["intonaco-civile-esterno", "intonaco-grezzo-esterno", "intonaco-deumidificante"],
  },
  {
    slug: "tinteggiatura-interni", nome: "Tinteggiatura interni", diCosa: "per tinteggiare gli interni", gruppo: "Intonaci e pitture", settore: "imbianchino", strumento: PITTURA,
    testo: "Guarda se la preparazione della parete è compresa: in Toscana lo è, in Puglia si paga a parte. A parità di lavoro, quindi, la distanza tra le due regioni è più grande di quella che vedi.",
    lavorazioni: ["idropittura-lavabile-interni", "tempera-interni", "stucco-veneziano", "posa-carta-da-parati"],
  },
  {
    slug: "pittura-esterni", nome: "Pittura esterni e ferro", diCosa: "della pittura per esterni", gruppo: "Intonaci e pitture", settore: "pittore",
    testo: "Solo una voce comprende il mezzo per lavorare in quota: la pittura silossanica toscana, con la piattaforma aerea. Nelle altre il ponteggio si aggiunge.",
    lavorazioni: ["pittura-esterni-quarzo", "pittura-esterni-idrorepellente", "pittura-silossanica-piattaforma", "verniciatura-infissi-ferro"],
  },
  {
    slug: "massetto", nome: "Massetto", diCosa: "del massetto", gruppo: "Pavimenti", settore: "pavimentista", strumento: MASSETTO,
    testo: "Tutti i prezzi sono per 5 cm di spessore. Con uno spessore diverso il prezzo cambia, quindi misura prima la quota disponibile.",
    lavorazioni: ["massetto-sabbia-cemento-5", "massetto-calcestruzzo-5", "massetto-armato-5", "massetto-alleggerito-5", "massetto-asciugamento-rapido"],
  },
  {
    slug: "posa-piastrelle", nome: "Posa piastrelle e marmo", diCosa: "per posare piastrelle e marmo", gruppo: "Pavimenti", settore: "piastrellista", strumento: PIASTRELLE,
    testo: "Qui trovi la sola manodopera con colla o malta, che la Toscana pubblica separata dal materiale. Per il prezzo con le piastrelle comprese guarda la pagina dei pavimenti in gres.",
    lavorazioni: ["posa-pavimento-piastrelle", "posa-pavimento-cotto", "posa-pavimento-marmo", "posa-rivestimento-gres", "posa-battiscopa"],
  },
  {
    slug: "pavimento-gres", nome: "Pavimento in gres", diCosa: "dei pavimenti in gres", gruppo: "Pavimenti", settore: "piastrellista", strumento: PIASTRELLE,
    testo: "Prezzi con piastrelle e posa insieme, come li pubblica la Puglia. Il formato conta: le lastre grandi costano di più. Il massetto si aggiunge.",
    lavorazioni: ["gres-30x60", "gres-60x60", "gres-120x120", "rivestimento-monocottura"],
  },
  {
    slug: "parquet", nome: "Parquet", diCosa: "del parquet", gruppo: "Pavimenti", settore: "pavimentista",
    testo: "La Toscana pubblica la sola posa, la Puglia legno e posa insieme: non sono prezzi da mettere uno contro l'altro.",
    lavorazioni: ["posa-parquet-prefinito", "posa-parquet-listoni", "parquet-lamparquet", "battiscopa-legno"],
  },
  {
    slug: "pavimento-vinilico", nome: "Pavimenti vinilici e linoleum", diCosa: "dei pavimenti vinilici", gruppo: "Pavimenti", settore: "pavimentista",
    testo: "Prezzi con materiale e posa insieme. Il sottofondo deve essere piano e asciutto: se va rasato, è una voce in più.",
    lavorazioni: ["pavimento-lvt", "pavimento-pvc-doghe", "pavimento-linoleum"],
  },
  {
    slug: "pavimenti-esterni", nome: "Autobloccanti e pavimenti in pietra", diCosa: "di autobloccanti e pavimenti industriali", gruppo: "Pavimenti", settore: "pavimentista",
    testo: "Per gli autobloccanti la Toscana pubblica la sola posa, la Puglia masselli e posa insieme, con la sabbia di allettamento. Scavo e fondo si aggiungono.",
    lavorazioni: ["posa-autobloccanti", "autobloccanti", "pavimento-industriale", "levigatura-pavimento-pietra"],
  },
  {
    slug: "cappotto-termico", nome: "Cappotto termico", diCosa: "del cappotto termico", gruppo: "Isolamento e tetto", settore: "edilizia",
    testo: "Contano il materiale e lo spessore: in EPS trovi il prezzo da 80 a 160 mm. Il ponteggio non è compreso. Per i prezzi pugliesi di lana minerale e sughero si aggiunge anche la finitura.",
    lavorazioni: ["cappotto-eps-80", "cappotto-eps-100", "cappotto-eps-120", "cappotto-eps-140", "cappotto-eps-160", "cappotto-lana-vetro-60", "cappotto-lana-roccia-100", "cappotto-lana-roccia-120", "cappotto-sughero-100", "cappotto-fibra-legno-100"],
  },
  {
    slug: "impermeabilizzazione", nome: "Guaina e impermeabilizzazione", diCosa: "di guaina e impermeabilizzazione", gruppo: "Isolamento e tetto", settore: "tetto",
    testo: "Il prezzo copre lo strato impermeabile. Togliere la guaina vecchia e preparare il fondo si contano a parte.",
    lavorazioni: ["guaina-bituminosa", "guaina-bituminosa-doppia", "guaina-ardesiata", "guaina-liquida", "impermeabilizzazione-terrazzo"],
  },
  {
    slug: "rifacimento-tetto", nome: "Manto del tetto", diCosa: "del manto di copertura", gruppo: "Isolamento e tetto", settore: "tetto",
    testo: "È il prezzo del solo manto di tegole. Struttura, isolamento, guaina, smontaggio del vecchio manto e ponteggio si sommano.",
    lavorazioni: ["tetto-marsigliesi", "tetto-coppi", "tetto-embrici-coppi", "tetto-tegole-cemento", "linea-vita"],
  },
  {
    slug: "grondaie-pluviali", nome: "Grondaie e pluviali", diCosa: "di grondaie e pluviali", gruppo: "Isolamento e tetto", settore: "tetto",
    testo: "Il prezzo è al metro e dipende soprattutto dal materiale: in Toscana una grondaia in rame costa più del doppio di una in acciaio.",
    lavorazioni: ["grondaia-acciaio", "grondaia-alluminio", "grondaia-rame", "grondaia-pvc", "pluviale-acciaio", "pluviale-alluminio", "pluviale-rame", "pluviale-pvc"],
  },
  {
    slug: "impianto-elettrico", nome: "Punti luce e prese", diCosa: "di punti luce e prese", gruppo: "Impianti", settore: "elettricista",
    testo: "Il prezzo è per ogni punto, dalla scatola di derivazione in poi: la linea principale è esclusa e le tracce nel muro hanno la loro voce. Per i punti luce il prezzo toscano comprende l'interruttore, quindi qui il confronto c'è solo dove il contenuto è lo stesso.",
    lavorazioni: ["punto-luce", "punto-comando", "punto-deviatore", "presa-10a", "presa-16a", "presa-bipasso", "presa-unel", "presa-tv", "punto-luce-vista", "tracce-forati", "citofono"],
  },
  {
    slug: "fotovoltaico", nome: "Fotovoltaico e wallbox", diCosa: "del fotovoltaico", gruppo: "Impianti", settore: "elettricista",
    testo: "La Toscana pubblica il prezzo dell'impianto completo, la Puglia quello dei singoli pezzi: da lì vengono le batterie. Le pratiche per la connessione non sono nella descrizione delle voci.",
    lavorazioni: ["fotovoltaico-3kw", "fotovoltaico-6kw", "fotovoltaico-6kw-accumulo", "batteria-fotovoltaico", "wallbox"],
  },
  {
    slug: "impianto-idraulico-bagno", nome: "Impianto idraulico del bagno", diCosa: "dell'impianto idraulico del bagno", gruppo: "Impianti", settore: "idraulico",
    testo: "Sono le voci per portare acqua e scarichi ai sanitari. I sanitari e la rubinetteria hanno la loro pagina.",
    lavorazioni: ["rete-bagno", "allaccio-lavabo", "attacco-lavatrice"],
  },
  {
    slug: "sanitari", nome: "Sanitari", diCosa: "dei sanitari installati", gruppo: "Impianti", settore: "idraulico",
    testo: "Prezzi con fornitura e posa. La Puglia mette la rubinetteria nel prezzo di lavabo, bidet, doccia e vasca: anche per questo costa di più.",
    lavorazioni: ["installazione-wc", "installazione-lavabo", "installazione-bidet", "installazione-piatto-doccia", "installazione-vasca"],
  },
  {
    slug: "scaldabagno", nome: "Scaldabagno", diCosa: "dello scaldabagno", gruppo: "Impianti", settore: "idraulico",
    testo: "Tre tecnologie a confronto: elettrico, a pompa di calore e a gas. Quello a pompa di calore ha il prezzo più alto.",
    lavorazioni: ["scaldacqua-elettrico-80", "scaldacqua-pompa-calore", "scaldabagno-gas"],
  },
  {
    slug: "caldaia-climatizzazione", nome: "Caldaia, pompa di calore e clima", diCosa: "di caldaie, pompe di calore e climatizzatori", gruppo: "Impianti", settore: "termoidraulico",
    testo: "Nelle voci di caldaie e pompe di calore i collegamenti elettrici sono esclusi. Per il riscaldamento a pavimento controlla se c'è il collettore: in Puglia è compreso, in Toscana no.",
    lavorazioni: ["caldaia-condensazione-acs", "pompa-calore-aria-acqua", "condizionatore-monosplit", "riscaldamento-pavimento", "radiatore-alluminio-elemento"],
  },
  {
    slug: "finestre", nome: "Finestre", diCosa: "delle finestre", gruppo: "Infissi", settore: "serramentista",
    testo: "La Puglia pubblica la finestra posata, al metro quadro, senza controtelaio. La Toscana pubblica la sola posa, a finestra.",
    lavorazioni: ["finestra-pvc-1-anta", "finestra-pvc-2-ante", "finestra-alluminio", "posa-finestra", "sostituzione-finestra"],
  },
  {
    slug: "porte-persiane", nome: "Porte, persiane e tapparelle", diCosa: "di porte, persiane e tapparelle", gruppo: "Infissi", settore: "falegname",
    testo: "La porta interna ha un prezzo a pezzo, il resto al metro quadro. Per le persiane il tiro al piano e le opere murarie sono esclusi.",
    lavorazioni: ["porta-interna", "portone-legno", "persiane-pvc", "tapparelle-pvc"],
  },
  {
    slug: "scavi", nome: "Scavi", diCosa: "degli scavi", gruppo: "Cantiere e giardino", settore: "edilizia",
    testo: "Prezzi al metro cubo, con mezzi meccanici e in terreno sciolto. Il trasporto a un impianto autorizzato fa salire molto il prezzo: guarda la voce dedicata.",
    lavorazioni: ["scavo-sbancamento", "scavo-sezione-obbligata", "scavo-sezione-trasporto"],
  },
  {
    slug: "ponteggio", nome: "Ponteggio", diCosa: "del ponteggio", gruppo: "Cantiere e giardino", settore: "edilizia",
    testo: "Il costo totale è montaggio, più noleggio per ogni mese dopo il primo, più smontaggio, per i metri quadri di facciata. Sono costi della sicurezza: non comprendono l'utile d'impresa.",
    lavorazioni: ["ponteggio-montaggio", "ponteggio-nolo", "ponteggio-smontaggio"],
  },
  {
    slug: "giardino", nome: "Prato, siepi e alberi", diCosa: "dei lavori in giardino", gruppo: "Cantiere e giardino", settore: "giardiniere",
    testo: "Sono prezzi per il verde pubblico, dove le superfici sono grandi: su un giardino piccolo il costo al metro quadro può essere più alto.",
    lavorazioni: ["prato-semina", "prato-rotoli", "taglio-prato", "potatura-siepe", "abbattimento-albero"],
  },
];

export const trovaPagina = (slug: string | undefined) => PAGINE_PREZZI.find((p) => p.slug === slug);

export const GRUPPI_PREZZI = [...new Set(PAGINE_PREZZI.map((p) => p.gruppo))];

const EDIZIONI = REGIONI_PREZZI.map((r) => `${FONTI_PREZZARI[r].regione} ${FONTI_PREZZARI[r].edizione}`).join(" e ");

const maiuscola = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Titoli e descrizioni: gli stessi nella pagina, nel prerender e nei dati strutturati. */
export const SEO_PREZZI = {
  indice: {
    title: "Prezzi ufficiali dei lavori edili: prezzari regionali | prevai",
    h1: "Prezzi ufficiali dei lavori",
    description: "Quanto costano i lavori secondo i prezzari regionali: demolizioni, intonaci, pavimenti, impianti e tetti, voce per voce, con codice e fonte. Gratis.",
  },
  pagina: (p: PaginaPrezzi) => ({
    title: `${p.nome}: prezzi da prezzario | prevai`,
    h1: `Prezzi ufficiali ${p.diCosa}`,
    description: `${maiuscola(p.nome)}: i prezzi dei prezzari di ${EDIZIONI}, voce per voce, con codice ufficiale e cosa comprendono.`,
  }),
  regione: (regione: string, edizione: number) => ({
    title: `Prezzario ${regione} ${edizione}: i prezzi dei lavori | prevai`,
    h1: `Prezzario ${regione} ${edizione}: i prezzi dei lavori più richiesti`,
    description: `I prezzi del prezzario ${regione} ${edizione} per i lavori più richiesti: demolizioni, pareti, pavimenti, impianti e tetti, con il codice ufficiale.`,
  }),
};
