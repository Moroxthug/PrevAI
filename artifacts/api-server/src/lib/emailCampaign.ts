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
import { letterLayout, lp, letterList, letterButton, image, divider, infoTable, esc, type Tone } from "./emailLayout.js";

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
  /** Who signs the letter, e.g. "Youssef\nPrevAI". Missing = "PrevAI". */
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

// Every block is drawn the way a person would write it in a plain email: no
// icons, no tinted boxes, no coloured accents. Only numbers (prices) get a panel.
function renderBlock(b: CampaignBlock, utm: (h: string) => string): string {
  switch (b.type) {
    case "text":
      return b.text
        .replace(/\r/g, "")
        .trim()
        .split(/\n{2,}/)
        .map((para) => lp(inline(para)))
        .join("");
    case "heading":
      return `<p class="l-head" style="margin:28px 0 10px;font-size:17px;line-height:1.4;font-weight:700;color:#101031;">${esc(b.text)}</p>`;
    case "image":
      return image(b.src, b.alt, { href: b.href ? utm(b.href) : undefined, radius: 6 });
    case "checklist":
      return letterList(b.items.map(inline));
    case "features":
      return letterList(b.items.map((it) => `<strong>${esc(it.title)}</strong> — ${inline(it.text)}`));
    case "callout":
      // `tone` is kept in the data for older campaigns; a letter just says it plainly.
      return lp(`<strong>${inline(b.text)}</strong>`);
    case "quote":
      return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 18px;"><tr><td class="l-panel l-ink" bgcolor="#f5f5f7" style="padding:14px 18px;background:#f5f5f7;border-radius:6px;font-size:15.5px;line-height:1.6;font-style:italic;color:#1f2028;">${inline(b.text)}${b.author ? `<div class="l-muted" style="margin-top:6px;font-style:normal;font-size:13px;color:#80818c;">${esc(b.author)}</div>` : ""}</td></tr></table>`;
    case "button":
      return letterButton(utm(b.href), b.label);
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
  const title = `<p class="l-head" style="margin:0 0 22px;font-size:21px;line-height:1.35;font-weight:700;letter-spacing:-0.2px;color:#101031;">${esc(content.heading)}</p>`;
  const hello = lp(content.firstName ? `Ciao ${esc(content.firstName)},` : "Ciao,");
  return letterLayout({
    title: content.subject,
    preheader: content.preheader,
    bodyHtml:
      title +
      hello +
      (content.lead ? lp(inline(content.lead)) : "") +
      content.blocks.map((b) => renderBlock(b, utm)).join("") +
      (content.cta ? letterButton(utm(content.cta.href), content.cta.label) : ""),
    signature: content.signature?.trim() || MARKET.brand,
    footerHtml: `Ti scriviamo perché hai un account ${MARKET.brand}.${opts.senderIdentity ? ` ${esc(opts.senderIdentity)}` : ""}`,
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
    lead: "hai aperto l'account su PrevAI ma non hai ancora fatto un preventivo. Ti faccio vedere quanto poco serve.",
    blocks: [
      { type: "text", text: "Scrivi il lavoro come lo spiegheresti a un collega, per esempio:" },
      { type: "quote", text: EXAMPLE_PROMPT },
      { type: "text", text: "PrevAI lo divide in voci con quantità e prezzi, più o meno così:" },
      EXAMPLE_PRICES,
      { type: "text", text: "Poi sistemi quello che non ti torna e lo mandi al cliente: PDF con il tuo logo o link da accettare online." },
    ],
    cta: { label: "Apri PrevAI", href: `${MARKET.siteUrl}/dashboard` },
    signature: "Youssef\nPrevAI",
  },
  /** Product news. */
  novita: {
    subject: "Due cose nuove su PrevAI",
    preheader: "Contratti firmati online e un'area dove il cliente trova tutto.",
    heading: "Cosa abbiamo aggiunto questo mese",
    lead: "due novità che ci avete chiesto in tanti.",
    blocks: [
      { type: "heading", text: "Contratti con firma online" },
      { type: "text", text: "Quando il cliente accetta il preventivo, il contratto parte da lì: lo firma dal telefono con un codice che gli arriva via email." },
      { type: "heading", text: "Area clienti" },
      { type: "text", text: "Preventivi, fatture, foto del cantiere e messaggi in un posto solo, così il cliente smette di chiederti le cose su WhatsApp." },
      { type: "text", text: "Se vuoi che i solleciti partano da soli, li trovi in Impostazioni → Automazioni." },
    ],
    cta: { label: "Apri PrevAI", href: `${MARKET.siteUrl}/dashboard` },
    signature: "Youssef\nPrevAI",
  },
};
