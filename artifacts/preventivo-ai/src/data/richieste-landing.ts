// FUNNEL-4 (riga 85, docs/FUNNEL-PLAN.md): testi della pagina per le imprese
// /imprese/richieste-clienti/, condivisi fra la pagina React e lo script di
// prerender (JSON-LD FAQPage).
//
// Regola di scrittura: niente numeri inventati (quante richieste arriveranno,
// quanto si guadagna, percentuali di risposta). Si dice cosa fa il servizio e
// con quali regole; i numeri veri arrivano dai conteggi, quando D29 li accende.

import { PREZZI_PIANI, RICHIESTA_PREZZO_CENTS, RICHIESTE_CONSERVAZIONE_GIORNI, RICHIESTE_LAVORI, RICHIESTE_PRIORITA_ORE, formatPrezzo } from "@workspace/config";
import { RICHIESTE_CLIENTI_ATTIVE } from "./funnel";

export const LANDING_RICHIESTE_PATH = "/imprese/richieste-clienti/";

/** In sitemap e indicizzabile solo quando il servizio è aperto (D27): prima promette una cosa che non c'è ancora. */
export function landingRichiesteIndicizzabile(): boolean {
  return RICHIESTE_CLIENTI_ATTIVE;
}

export const LANDING_RICHIESTE_SEO = {
  title: "Richieste di preventivo dei clienti della tua zona | PrevAI per le imprese",
  description: `I clienti della tua zona descrivono il lavoro su PrevAI. La prima impresa che prende la richiesta riceve i contatti, da sola. Inclusa da ${PREZZI_PIANI.monthly_pro.nome} in su, ${formatPrezzo(RICHIESTA_PREZZO_CENTS)} con gli altri piani.`,
};

/** FUNNEL-7: quanto costa prendere una richiesta, piano per piano. */
export const PREZZO_RICHIESTA = formatPrezzo(RICHIESTA_PREZZO_CENTS);
export const PIANI_RICHIESTE = [
  { titolo: `${PREZZO_RICHIESTA}`, per: " a richiesta", testo: `Senza piano, ${PREZZI_PIANI.monthly_starter.nome} e ${PREZZI_PIANI.monthly_clienti.nome}: paghi solo quelle che prendi` },
  { titolo: "Incluse", per: "", testo: `${PREZZI_PIANI.monthly_pro.nome}, ${formatPrezzo(PREZZI_PIANI.monthly_pro.mensileCents)} al mese: prendi tutte quelle che vuoi` },
  { titolo: "Incluse", per: ` + ${RICHIESTE_PRIORITA_ORE} ore`, testo: `${PREZZI_PIANI.monthly_elite.nome}: vedi le richieste nuove in esclusiva per ${RICHIESTE_PRIORITA_ORE} ore` },
];

export type FaqRichieste = { domanda: string; risposta: string };

export const FAQ_LANDING_RICHIESTE: readonly FaqRichieste[] = [
  {
    domanda: "Quanto costa ogni richiesta?",
    risposta: `Vederle è gratis. Prenderne una costa ${PREZZO_RICHIESTA}, e solo quando la prendi: niente crediti da ricaricare. Con ${PREZZI_PIANI.monthly_pro.nome} e ${PREZZI_PIANI.monthly_elite.nome} sono incluse. Se paghi e nel frattempo un'altra impresa l'ha presa, ti rimborsiamo subito.`,
  },
  {
    domanda: "Quante richieste riceverò?",
    risposta: "Dipende da quanti clienti cercano il tuo mestiere nella tua provincia, e non promettiamo numeri. Quando avremo abbastanza richieste, questa pagina mostrerà quante ne arrivano per provincia e mestiere: solo numeri veri, e solo da 5 in su.",
  },
  {
    domanda: "Chi si prende la richiesta?",
    risposta: `La prima impresa che la prende. La vedono tutte le imprese che hanno acceso "Ricevi richieste", fanno quel mestiere e lavorano in quella provincia, senza nome né contatti del cliente. Chi la prende riceve i contatti e la richiesta si chiude per le altre: il cliente viene chiamato da una sola impresa. Le imprese ${PREZZI_PIANI.monthly_elite.nome} vedono quelle nuove in esclusiva per ${RICHIESTE_PRIORITA_ORE} ore; se nessuna la prende, si apre a tutti.`,
  },
  {
    domanda: "Quali lavori e quali zone posso scegliere?",
    risposta: `${RICHIESTE_LAVORI.length} mestieri, dalla ristrutturazione all'impianto elettrico, e fino a 10 province. Li scegli in Impostazioni → Richieste dei clienti e li cambi quando vuoi.`,
  },
  {
    domanda: "Come arriva la richiesta?",
    risposta: "Ti avvisiamo con un'email e una notifica sul telefono: lavoro, zona, tempi e descrizione. La trovi in Richieste. Quando la prendi, il cliente entra nei tuoi Contatti con nome, email e telefono, e il preventivo lo prepari nello stesso programma.",
  },
  {
    domanda: "Il cliente sa chi lo chiamerà?",
    risposta: "Sì. Quando prendi la richiesta, gli scriviamo il nome e i contatti della tua impresa, così risponde a una chiamata che si aspetta.",
  },
  {
    domanda: "Cosa posso fare con i dati del cliente?",
    risposta: `Contattarlo per quel lavoro: è il consenso che ha dato. Non puoi usarli per altro, per esempio per pubblicità. Noi cancelliamo la richiesta dopo ${RICHIESTE_CONSERVAZIONE_GIORNI} giorni, o prima se il cliente ce lo chiede.`,
  },
];
