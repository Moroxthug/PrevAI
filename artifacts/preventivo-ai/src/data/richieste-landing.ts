// FUNNEL-4 (riga 85, docs/FUNNEL-PLAN.md): testi della pagina per le imprese
// /imprese/richieste-clienti/, condivisi fra la pagina React e lo script di
// prerender (JSON-LD FAQPage).
//
// Regola di scrittura: niente numeri inventati (quante richieste arriveranno,
// quanto si guadagna, percentuali di risposta). Si dice cosa fa il servizio e
// con quali regole; i numeri veri arrivano dai conteggi, quando D29 li accende.

import { PREZZI_PIANI, RICHIESTE_CONSERVAZIONE_GIORNI, RICHIESTE_LAVORI, RICHIESTE_MAX_IMPRESE, formatPrezzo } from "@workspace/config";
import { RICHIESTE_CLIENTI_ATTIVE } from "./funnel";

export const LANDING_RICHIESTE_PATH = "/imprese/richieste-clienti/";

/** In sitemap e indicizzabile solo quando il servizio è aperto (D27): prima promette una cosa che non c'è ancora. */
export function landingRichiesteIndicizzabile(): boolean {
  return RICHIESTE_CLIENTI_ATTIVE;
}

export const LANDING_RICHIESTE_SEO = {
  title: "Richieste di preventivo dei clienti della tua zona | PrevAI per le imprese",
  description: `I clienti descrivono il lavoro su PrevAI e noi giriamo la richiesta a non più di ${RICHIESTE_MAX_IMPRESE} imprese di quel mestiere e di quella provincia, a turno. Inclusa nei piani a pagamento, mai a contatto.`,
};

const PIANI_INCLUSI = [PREZZI_PIANI.monthly_starter, PREZZI_PIANI.monthly_clienti, PREZZI_PIANI.monthly_pro];

export const PIANI_RICHIESTE = PIANI_INCLUSI.map((p) => ({ nome: p.nome, prezzo: formatPrezzo(p.mensileCents) }));

export type FaqRichieste = { domanda: string; risposta: string };

export const FAQ_LANDING_RICHIESTE: readonly FaqRichieste[] = [
  {
    domanda: "Quanto costa ogni richiesta?",
    risposta: `Niente. Le richieste sono incluse nei piani a pagamento (${PIANI_INCLUSI.map((p) => p.nome).join(", ")} e Su misura): non compri contatti e non ci sono crediti. Nella prova gratuita le richieste non arrivano.`,
  },
  {
    domanda: "Quante richieste riceverò?",
    risposta: "Dipende da quanti clienti cercano il tuo mestiere nella tua provincia, e non promettiamo numeri. Quando avremo abbastanza richieste, questa pagina mostrerà quante ne arrivano per provincia e mestiere: solo numeri veri, e solo da 5 in su.",
  },
  {
    domanda: "Chi decide quali imprese ricevono una richiesta?",
    risposta: `Le regole, non un'asta. La richiesta va alle imprese che hanno acceso "Ricevi richieste", fanno quel mestiere e lavorano in quella provincia, al massimo ${RICHIESTE_MAX_IMPRESE}. Se sono di più, si va a turno: prima chi non ne ha ricevute da più tempo.`,
  },
  {
    domanda: "Quali lavori e quali zone posso scegliere?",
    risposta: `${RICHIESTE_LAVORI.length} mestieri, dalla ristrutturazione all'impianto elettrico, e fino a 10 province. Li scegli in Impostazioni → Richieste dei clienti e li cambi quando vuoi.`,
  },
  {
    domanda: "Come arriva la richiesta?",
    risposta: "Nei tuoi Contatti di PrevAI, con lavoro, zona, tempi e la descrizione del cliente. Ti arrivano anche un'email e una notifica sul telefono. Rispondendo all'email scrivi direttamente al cliente, e il preventivo lo prepari nello stesso programma.",
  },
  {
    domanda: "Il cliente sa a chi è andata la sua richiesta?",
    risposta: "Sì. Gli scriviamo il nome e i contatti delle imprese a cui l'abbiamo girata, così sa chi lo chiamerà.",
  },
  {
    domanda: "Cosa posso fare con i dati del cliente?",
    risposta: `Contattarlo per quel lavoro: è il consenso che ha dato. Non puoi usarli per altro, per esempio per pubblicità. Noi cancelliamo la richiesta dopo ${RICHIESTE_CONSERVAZIONE_GIORNI} giorni, o prima se il cliente ce lo chiede.`,
  },
];
