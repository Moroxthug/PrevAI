// FUNNEL-5: i testi delle email di recupero. Stesso disegno delle campagne
// (layout() con l'eroe PrevAI), firma "Il team di PrevAI", link di
// disiscrizione sempre presente: sono email che l'utente non ha chiesto.
//
// Regola dei testi: solo cose vere per chi le riceve. Chi è nella sequenza
// "primo_preventivo" non ha preventivi, quindi la prova di 7 giorni non è
// ancora partita (parte con il primo preventivo, quotes/trial.ts).

import { MARKET, PREZZI_PIANI, RICHIESTA_PREZZO_CENTS, formatPrezzo } from "@workspace/config";
import { esc, layout, p, quote, steps } from "../lib/emailLayout.js";
import { EXAMPLE_PROMPT, EXAMPLE_PRICES, pricesTable, withUtm } from "../lib/emailCampaign.js";
import type { SequenzaId } from "./sequenze.js";

export type EmailRecupero = { subject: string; html: string };

type Opzioni = { firstName: string | null; unsubscribeUrl: string; senderIdentity: string | null };

type Contenuto = {
  subject: string;
  preheader: string;
  heading: string;
  lead: string;
  cta: { label: string; path: string };
  corpo: (link: (path: string) => string) => string;
  perche: string;
};

const FIRMA = "Il team di PrevAI";

const CONTENUTI: Record<SequenzaId, Record<number, Contenuto>> = {
  primo_preventivo: {
    1: {
      subject: "Il tuo primo preventivo in un minuto",
      preheader: "Scrivi il lavoro come lo diresti a un collega: voci, quantità e prezzi li prepara PrevAI.",
      heading: "Prova con un lavoro che hai in ballo",
      lead: "Scrivilo come lo diresti a un collega. Voci, quantità e prezzi li prepara PrevAI.",
      cta: { label: "Crea il primo preventivo", path: "/dashboard/new" },
      corpo: () =>
        p("hai aperto l'account ma non hai ancora fatto un preventivo. Prendi un lavoro vero e scrivilo così:") +
        quote(EXAMPLE_PROMPT) +
        p("PrevAI lo divide in voci con quantità e prezzi, più o meno così:") +
        pricesTable(EXAMPLE_PRICES) +
        p("Poi sistemi quello che non ti torna e lo mandi al cliente. La prova gratuita di 7 giorni parte dal primo preventivo: finché non lo fai, non hai consumato niente."),
      perche: "ti sei iscritto a PrevAI e non hai ancora fatto il primo preventivo",
    },
    2: {
      subject: "Tre modi per partire con PrevAI",
      preheader: "Da una riga di testo, dal tuo listino o dai preventivi che hai già.",
      heading: "Non serve partire da zero",
      lead: "Se hai già un listino o dei vecchi preventivi, PrevAI parte da lì.",
      cta: { label: "Apri PrevAI", path: "/dashboard" },
      corpo: (link) =>
        p("tre strade, scegli quella che ti somiglia di più:") +
        steps([
          `<b>Da una riga di testo.</b> Descrivi il lavoro e ottieni voci, quantità e prezzi. <a href="${esc(link("/dashboard/new"))}">Nuovo preventivo</a>`,
          `<b>Dal tuo listino.</b> Carica i tuoi prezzi: l'IA usa quelli, non prezzi medi. <a href="${esc(link("/dashboard/catalog"))}">Listino prezzi</a>`,
          `<b>Dai vecchi preventivi.</b> Importa fogli di calcolo o PDF: niente diventa un preventivo finché non lo confermi. <a href="${esc(link("/dashboard/imports"))}">Importa</a>`,
        ]) +
        p("La prova gratuita di 7 giorni parte solo quando fai il primo preventivo."),
      perche: "ti sei iscritto a PrevAI e non hai ancora fatto il primo preventivo",
    },
    3: {
      subject: "Ti possiamo aiutare?",
      preheader: "Se qualcosa ti ha fermato, rispondi a questa email.",
      heading: "Una domanda sola",
      lead: "Cosa ti ha fermato prima del primo preventivo?",
      cta: { label: "Crea il primo preventivo", path: "/dashboard/new" },
      corpo: (link) =>
        p("se qualcosa non era chiaro, o non funzionava come ti aspettavi, rispondi a questa email: arriva al nostro supporto e ti rispondiamo noi.") +
        p(`Se preferisci fare da solo, le guide passo passo sono nel <a href="${esc(link("/help/"))}">Centro assistenza</a>.`) +
        p("È l'ultima email di questa serie. La prova di 7 giorni resta lì: parte quando fai il primo preventivo."),
      perche: "ti sei iscritto a PrevAI e non hai ancora fatto il primo preventivo. È l'ultima di questa serie",
    },
  },
  zona: {
    1: {
      subject: "Le richieste dei clienti della tua zona",
      preheader: "Imposta mestieri e province: vedi le richieste della tua zona e prendi quelle che ti interessano.",
      heading: "Imposta mestieri e zona",
      lead: "Chi cerca un'impresa su PrevAI descrive il lavoro e la provincia. Le imprese della zona la vedono: la prima che la prende riceve i contatti del cliente, da sola.",
      cta: { label: "Imposta mestieri e zona", path: "/dashboard/settings/richieste" },
      corpo: (link) =>
        p(`prendere una richiesta costa ${formatPrezzo(RICHIESTA_PREZZO_CENTS)}, e solo se la prendi. Con ${PREZZI_PIANI.monthly_pro.nome} (${formatPrezzo(PREZZI_PIANI.monthly_pro.mensileCents)} al mese) e ${PREZZI_PIANI.monthly_elite.nome} sono incluse.`) +
        p("Se imposti adesso mestieri e province, ti avvisiamo appena arriva una richiesta della tua zona.") +
        p(`<a href="${esc(link("/imprese/richieste-clienti/"))}">Come funzionano le richieste dei clienti</a>`),
      perche: "sei in prova su PrevAI e non hai ancora impostato mestieri e zona",
    },
  },
};

export function passiDisponibili(seq: SequenzaId): number[] {
  return Object.keys(CONTENUTI[seq]).map(Number);
}

export function buildEmailRecupero(seq: SequenzaId, passo: number, o: Opzioni): EmailRecupero {
  const c = CONTENUTI[seq][passo];
  if (!c) throw new Error(`Nessun testo per ${seq} passo ${passo}`);
  const link = (path: string) => withUtm(`${MARKET.siteUrl}${path}`, `recupero_${seq}_${passo}`);
  const ciao = o.firstName ? `Ciao ${esc(o.firstName)},` : "Ciao,";
  return {
    subject: c.subject,
    html: layout({
      title: c.subject,
      preheader: c.preheader,
      heading: c.heading,
      lead: c.lead,
      heroCta: { href: link(c.cta.path), label: c.cta.label },
      bodyHtml: p(ciao) + c.corpo(link),
      signature: FIRMA,
      footerHtml: `Ti scriviamo perché ${c.perche}.${o.senderIdentity ? `<br/>${esc(o.senderIdentity)}` : ""}`,
      unsubscribeUrl: o.unsubscribeUrl,
    }),
  };
}
