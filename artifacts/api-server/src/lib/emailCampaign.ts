// EMAIL-1: template for marketing campaigns to PrevAI's own users.
//
// A campaign is data (blocks), not HTML: whoever writes it — the owner, the
// admin page later, or Claude — fills a CampaignContent and gets an email
// that matches every other PrevAI email, dark mode included.
//
// Legal (Italy): campaigns to registered users rely on the "soft spam"
// exception (art. 130 c.4 D.Lgs. 196/2003) — similar services, opt-out offered
// in every message. So `unsubscribeUrl` is REQUIRED here, and the sender
// should also set the List-Unsubscribe headers (see campaignHeaders()).

import { MARKET } from "@workspace/config";
import { layout, p, h2, checklist, featureGrid, callout, quoteHtml, button, image, divider, infoTable, esc, type Tone } from "./emailLayout.js";

/** A price list: what PrevAI produces, shown as an example. Last row is the total. */
export type PricesBlock = { type: "prices"; title: string; note?: string; rows: Array<{ label: string; value: string }>; total?: { label: string; value: string } };

export type CampaignBlock =
  | PricesBlock
  | { type: "text"; text: string } // plain text, blank line = new paragraph, **bold** allowed
  | { type: "heading"; text: string }
  | { type: "image"; src: string; alt: string; href?: string }
  | { type: "checklist"; items: string[] }
  | { type: "features"; items: Array<{ title: string; text: string }> }
  | { type: "callout"; text: string; tone?: Tone }
  | { type: "quote"; text: string; author?: string }
  | { type: "button"; label: string; href: string; variant?: "primary" | "dark" | "ghost" }
  | { type: "divider" };

export type CampaignContent = {
  /** Subject line (not rendered in the body). */
  subject: string;
  /** Inbox preview text — the second thing people read. */
  preheader: string;
  heading: string;
  lead?: string;
  blocks: CampaignBlock[];
  /** Main call to action, rendered after the blocks. */
  cta?: { label: string; href: string };
  /** Who signs, e.g. "Il team di PrevAI". Never a real person's name. Missing = "PrevAI". */
  signature?: string;
  /** Personalisation: "Ciao {nome}," is added at the top when given. */
  firstName?: string | null;
};

/** **bold** and line breaks, everything else escaped. */
function inline(text: string): string {
  return esc(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br/>");
}

/** Adds UTM parameters to links that point at our own site. */
export function withUtm(href: string, campaign: string): string {
  try {
    const u = new URL(href);
    if (!u.hostname.endsWith(MARKET.domain)) return href;
    if (!u.searchParams.has("utm_source")) u.searchParams.set("utm_source", "email");
    if (!u.searchParams.has("utm_medium")) u.searchParams.set("utm_medium", "campaign");
    if (!u.searchParams.has("utm_campaign")) u.searchParams.set("utm_campaign", campaign);
    return u.toString();
  } catch {
    return href;
  }
}

// Blocks in the campaign style: hierarchy from type and spacing, one neutral
// panel for notes/examples/prices, a small brand dot for lists — no tick
// bubbles or coloured pills.
function renderBlock(b: CampaignBlock, utm: (h: string) => string): string {
  switch (b.type) {
    case "text":
      return b.text
        .replace(/\r/g, "")
        .trim()
        .split(/\n{2,}/)
        .map((para) => p(inline(para)))
        .join("");
    case "heading":
      return h2(b.text);
    case "image":
      return image(b.src, b.alt, { href: b.href ? utm(b.href) : undefined, radius: 12 });
    case "checklist":
      return checklist(b.items.map(inline));
    case "features":
      return featureGrid(b.items.map((it) => ({ title: it.title, html: inline(it.text) })));
    case "callout":
      // The panel is always neutral; warning/danger only colour the words.
      return callout(inline(b.text), b.tone);
    case "quote":
      return quoteHtml(inline(b.text), b.author);
    case "button":
      return button(utm(b.href), b.label, { variant: b.variant });
    case "divider":
      return divider();
    case "prices":
      return pricesTable(b);
  }
}

export function pricesTable(b: PricesBlock): string {
  const rows: Array<[string, string]> = b.rows.map((r) => [r.label, esc(r.value)]);
  if (b.total) rows.push([b.total.label, esc(b.total.value)]);
  return infoTable(rows, { emphasizeLast: !!b.total, title: b.title, note: b.note });
}

/** The example used in onboarding emails: one sentence in, a priced quote out. */
export const EXAMPLE_PROMPT = "Rifacimento bagno 6 mq: demolizione piastrelle, nuovo impianto idraulico, posa gres 60x60, sanitari sospesi e box doccia.";
export const EXAMPLE_PRICES: PricesBlock = {
  type: "prices",
  title: "Rifacimento bagno 6 m²",
  note: "Esempio · prezzi indicativi, IVA esclusa",
  rows: [
    { label: "Demolizione e smaltimento piastrelle", value: "€ 650" },
    { label: "Nuovo impianto idraulico", value: "€ 1.900" },
    { label: "Fornitura e posa gres 60×60", value: "€ 1.450" },
    { label: "Sanitari sospesi e box doccia", value: "€ 1.600" },
  ],
  total: { label: "Totale", value: "€ 5.600" },
};

export function buildCampaignEmail(content: CampaignContent, opts: { unsubscribeUrl: string; campaignId: string; senderIdentity?: string | null }): string {
  const utm = (h: string) => withUtm(h, opts.campaignId);
  const hello = p(content.firstName ? `Ciao ${esc(content.firstName)},` : "Ciao,");
  return layout({
    title: content.subject,
    preheader: content.preheader,
    heading: content.heading,
    lead: content.lead,
    heroCta: content.cta ? { href: utm(content.cta.href), label: content.cta.label } : undefined,
    bodyHtml: hello + content.blocks.map((b) => renderBlock(b, utm)).join(""),
    signature: content.signature?.trim() || MARKET.brand,
    footerHtml: `Ti scriviamo perché hai un account ${MARKET.brand}.${opts.senderIdentity ? `<br/>${esc(opts.senderIdentity)}` : ""}`,
    unsubscribeUrl: opts.unsubscribeUrl,
  });
}

/** RFC 8058 one-click unsubscribe headers (Gmail/Yahoo bulk-sender rules). */
export function campaignHeaders(unsubscribeUrl: string): Record<string, string> {
  return {
    "List-Unsubscribe": `<${unsubscribeUrl}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

// ── Starter campaigns (copy the owner can reuse/edit) ───────────────────────

export const CAMPAIGN_EXAMPLES: Record<string, CampaignContent> = {
  /** For people who registered but haven't made a quote yet. */
  attivazione: {
    subject: "Il tuo primo preventivo",
    preheader: "Una riga scritta come la diresti a un collega basta per partire.",
    heading: "Prova con un lavoro vero",
    lead: "Una riga scritta come la diresti a un collega. Il resto lo prepara PrevAI.",
    blocks: [
      { type: "text", text: "hai aperto l'account ma non hai ancora fatto un preventivo. Prova con un lavoro che hai in ballo, scritto così:" },
      { type: "quote", text: EXAMPLE_PROMPT },
      { type: "text", text: "PrevAI lo divide in voci con quantità e prezzi, più o meno così:" },
      EXAMPLE_PRICES,
      { type: "text", text: "Poi sistemi quello che non ti torna e lo mandi al cliente: PDF con il tuo logo o link da accettare online." },
    ],
    cta: { label: "Apri PrevAI", href: `${MARKET.siteUrl}/dashboard` },
    signature: "Il team di PrevAI",
  },
  /** Product news. */
  novita: {
    subject: "Due cose nuove su PrevAI",
    preheader: "Contratti firmati online e un'area dove il cliente trova tutto.",
    heading: "Cosa abbiamo aggiunto questo mese",
    lead: "Contratti firmati dal telefono e un posto unico dove il cliente trova tutto.",
    blocks: [
      { type: "heading", text: "Contratti con firma online" },
      { type: "text", text: "Quando il cliente accetta il preventivo, il contratto parte da lì: lo firma dal telefono con un codice che gli arriva via email." },
      { type: "heading", text: "Area clienti" },
      { type: "text", text: "Preventivi, fatture, foto del cantiere e messaggi in un posto solo, così il cliente smette di chiederti le cose su WhatsApp." },
      { type: "text", text: "Se vuoi che i solleciti partano da soli, li trovi in Impostazioni → Automazioni." },
    ],
    cta: { label: "Apri PrevAI", href: `${MARKET.siteUrl}/dashboard` },
    signature: "Il team di PrevAI",
  },
};
