// EMAIL-1/4: one layout for every email PrevAI sends.
//
// Rules this file follows, because mail clients are hostile:
//  • Tables + inline styles only for structure. The <style> block only adds
//    progressive extras (dark mode, phone sizes) — the email must look right
//    with it stripped (Gmail on some accounts, Outlook desktop).
//  • Dark mode. Three families of clients:
//      1. Apple Mail / iOS Mail / Outlook.com / Outlook app: honour
//         `prefers-color-scheme` + [data-ogsc]/[data-ogsb] → we ship a real dark palette.
//      2. Gmail app (iOS/Android): forcibly inverts colours, never images and
//         never `background-image` → anything that must stay a fixed colour
//         (brand hero, company-logo chip, buttons) is either an image or carries a
//         `background-image: linear-gradient(c,c)` twin of its background colour.
//      3. Clients with no dark mode: plain light design.
//
// Look (EMAIL-4, after the owner's "it screams AI"): the way the big senders
// do it (Stripe, Airbnb, Linear).
//  • PrevAI → its users: a branded hero (public/email/campaign-hero.png, navy
//    with a soft glow and the logo, an image so nobody recolours it) and the
//    headline in white on the navy band under it.
//  • A company → its customers: the company's logo on a white header, the
//    headline in the body. Those emails are the company's, not PrevAI's.
//  • Then a calm white body, one neutral panel colour for numbers/notes/codes,
//    a navy button without arrows, a centred quiet footer.
//  • Never: tick bubbles, tinted status pills, coloured side bars, a real
//    person's name as a default signature.

import { MARKET } from "@workspace/config";
import { getBaseUrl } from "./baseUrl.js";
import { emailLogoSrc } from "./logo.js";

export function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// ── Palette (dashboard: navy #101031, purple #6c2bd9, teal #0a7580) ──────────
export const C = {
  page: "#eef0f4",
  card: "#ffffff",
  panel: "#f6f7f9",
  line: "#e9eaf0",
  navy: "#101031",
  ink: "#262838",
  muted: "#73758a",
  purple: "#6c2bd9",
  purpleT: "#f1edfd",
  teal: "#0a7580",
  tealT: "#e3f5f4",
  heroText: "#c9cae6",
} as const;

export type Tone = "brand" | "success" | "warning" | "danger" | "info";
/** Tone only colours the words of a note (warnings must read as warnings); the panel stays neutral. */
const TONE_TEXT: Record<Tone, string | null> = {
  brand: null,
  success: null,
  info: null,
  warning: "#8a3a0c",
  danger: "#9b1c14",
};

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif";
const TABLE = `role="presentation" cellpadding="0" cellspacing="0" border="0"`;

function asset(name: string): string {
  return `${getBaseUrl()}/email/${name}`;
}

/** A solid background that the Gmail app will not invert. */
function fixedBg(color: string): string {
  return `background-color:${color};background-image:linear-gradient(${color},${color});`;
}

export function unescapeHtml(s: string): string {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

// ── Building blocks ─────────────────────────────────────────────────────────

export function p(html: string, opts: { muted?: boolean; small?: boolean; center?: boolean; lead?: boolean } = {}): string {
  if (opts.lead) return `<p class="e-ink" style="margin:0 0 22px;font-size:17.5px;line-height:1.6;color:${C.ink};">${html}</p>`;
  const size = opts.small ? "13.5px" : "16px";
  const color = opts.muted ? C.muted : C.ink;
  // `center` is accepted for old callers but ignored: one left edge reads cleaner than mixed alignment.
  return `<p class="${opts.muted ? "e-muted" : "e-ink"}" style="margin:0 0 18px;font-size:${size};line-height:1.7;color:${color};">${html}</p>`;
}

export function h2(text: string): string {
  return `<p class="e-title" style="margin:34px 0 10px;font-size:19px;line-height:1.35;font-weight:700;letter-spacing:-0.3px;color:${C.navy};">${esc(text)}</p>`;
}

/**
 * Bulletproof button (Outlook desktop, dark-mode inversion). Full width on phones.
 * "primary"/"dark" = navy; "ghost" = outlined; "light" = white, for the navy hero.
 */
export function button(href: string, label: string, opts: { variant?: "primary" | "dark" | "ghost" | "light"; align?: "center" | "left" } = {}): string {
  const v = opts.variant ?? "primary";
  if (v === "ghost") {
    return `<table ${TABLE} class="e-btn e-btn-ghost" style="margin:10px 0 26px;">
<tr><td style="border-radius:10px;">
<a href="${esc(href)}" target="_blank" style="display:inline-block;padding:14px 24px;font-family:${FONT};font-size:15px;font-weight:600;line-height:1;color:${C.navy};text-decoration:none;border-radius:10px;border:1.5px solid ${C.line};">${esc(label)}</a>
</td></tr></table>`;
  }
  const bg = v === "light" ? "#ffffff" : C.navy;
  const fg = v === "light" ? C.navy : "#ffffff";
  return `<table ${TABLE} class="e-btn ${v === "light" ? "" : "e-btn-solid"}" style="margin:${v === "light" ? "28px 0 0" : "10px 0 26px"};">
<tr><td bgcolor="${bg}" style="border-radius:10px;${fixedBg(bg)}">
<a href="${esc(href)}" target="_blank" style="display:inline-block;padding:15px 26px;font-family:${FONT};font-size:15px;font-weight:600;line-height:1;color:${fg};text-decoration:none;border-radius:10px;">${esc(label)}</a>
</td></tr></table>`;
}

function panel(inner: string, margin = "6px 0 24px", padding = "8px 22px"): string {
  return `<table ${TABLE} width="100%" class="e-panel" bgcolor="${C.panel}" style="margin:${margin};background:${C.panel};border-radius:12px;"><tr><td style="padding:${padding};">${inner}</td></tr></table>`;
}

/** Rows of label (HTML) / value (HTML). The last row can be the total. */
export function infoRowsHtml(rows: Array<[string, string]>, opts: { emphasizeLast?: boolean; title?: string; note?: string } = {}): string {
  const body = rows
    .map(([labelHtml, valueHtml], i) => {
      const strong = i === rows.length - 1 && opts.emphasizeLast;
      const border = i === 0 && !opts.title ? "" : `border-top:1px solid ${C.line};`;
      return `<tr>
<td class="${strong ? "e-title" : "e-muted"} e-line" style="padding:${strong ? "16px" : "13px"} 12px ${strong ? "16px" : "13px"} 0;${border}vertical-align:baseline;font-size:${strong ? "15px" : "14.5px"};font-weight:${strong ? "700" : "400"};color:${strong ? C.navy : C.muted};">${labelHtml}</td>
<td align="right" class="${strong ? "e-accent" : "e-title"} e-line" style="padding:${strong ? "16px" : "13px"} 0;${border}vertical-align:baseline;font-size:${strong ? "20px" : "14.5px"};font-weight:${strong ? "800" : "600"};letter-spacing:${strong ? "-0.3px" : "0"};color:${strong ? C.purple : C.navy};text-align:right;white-space:nowrap;">${valueHtml}</td>
</tr>`;
    })
    .join("");
  const head = opts.title
    ? `<tr><td colspan="2" style="padding:14px 0 12px;"><div class="e-title" style="font-size:15px;font-weight:700;color:${C.navy};">${esc(opts.title)}</div>${opts.note ? `<div class="e-muted" style="margin-top:3px;font-size:12.5px;color:${C.muted};">${esc(opts.note)}</div>` : ""}</td></tr>`
    : "";
  return panel(`<table ${TABLE} width="100%">${head}${body}</table>`);
}

/** Label / value rows (labels are plain text). Last row can be emphasised (totals). */
export function infoTable(rows: Array<[string, string]>, opts: { emphasizeLast?: boolean; title?: string; note?: string } = {}): string {
  return infoRowsHtml(
    rows.map(([l, v]) => [esc(l), v]),
    opts,
  );
}

/** A note set apart in the neutral panel. Warnings/errors colour the words, never the box. */
export function callout(html: string, tone: Tone = "brand"): string {
  const color = TONE_TEXT[tone];
  return panel(`<div class="${color ? `e-tone-${tone}` : "e-ink"}" style="font-size:15.5px;line-height:1.6;color:${color ?? C.ink};">${html}</div>`, "6px 0 24px", "18px 22px");
}

/** Quoted words (HTML) — a customer's note, an example of what to write. */
export function quoteHtml(html: string, author?: string): string {
  return panel(
    `<div class="e-title" style="font-size:16px;line-height:1.6;color:${C.navy};white-space:pre-wrap;">&ldquo;${html}&rdquo;</div>${author ? `<div class="e-muted" style="margin-top:8px;font-size:13px;color:${C.muted};">${esc(author)}</div>` : ""}`,
    "6px 0 24px",
    "18px 22px",
  );
}

export function quote(text: string, author?: string): string {
  return quoteHtml(esc(text), author);
}

/** Large one-time code. */
export function code(value: string): string {
  return `<table ${TABLE} style="margin:12px 0 26px;">
<tr><td class="e-panel e-title" bgcolor="${C.panel}" style="padding:18px 28px;background:${C.panel};border-radius:12px;font-family:'SF Mono',Menlo,Consolas,monospace;font-size:34px;font-weight:700;letter-spacing:10px;color:${C.navy};">${esc(value)}</td></tr></table>`;
}

/** Numbered steps. `items` are HTML. */
export function steps(items: string[]): string {
  const rows = items
    .map(
      (html, i) => `<tr>
<td width="40" valign="top" class="e-line" style="padding:15px 0;${i ? `border-top:1px solid ${C.line};` : ""}"><div class="e-title" style="font-size:14px;font-weight:800;color:${C.navy};">${i + 1}.</div></td>
<td valign="top" class="e-ink e-line" style="padding:15px 0;${i ? `border-top:1px solid ${C.line};` : ""}font-size:15.5px;line-height:1.55;color:${C.ink};">${html}</td>
</tr>`,
    )
    .join("");
  return `<table ${TABLE} width="100%" style="margin:4px 0 18px;">${rows}</table>`;
}

/** Bulleted list: a small brand dot, generous rows. `items` are HTML. */
export function checklist(items: string[]): string {
  const rows = items
    .map(
      (html) =>
        `<tr><td width="22" valign="top" style="padding:10px 0 0;"><div style="width:6px;height:6px;border-radius:3px;${fixedBg(C.purple)}font-size:0;line-height:0;">&nbsp;</div></td><td class="e-ink" style="padding:0 0 12px;font-size:16px;line-height:1.65;color:${C.ink};">${html}</td></tr>`,
    )
    .join("");
  return `<table ${TABLE} width="100%" style="margin:4px 0 18px;">${rows}</table>`;
}

/** Hairline separator. */
export function divider(): string {
  return `<table ${TABLE} width="100%" style="margin:28px 0;"><tr><td class="e-line" style="border-top:1px solid ${C.line};font-size:0;line-height:0;height:1px;">&nbsp;</td></tr></table>`;
}

/** Full-width image (campaigns). Width in px at 1x; supply a 2x source. */
export function image(src: string, alt: string, opts: { href?: string; radius?: number } = {}): string {
  const img = `<img src="${esc(src)}" alt="${esc(alt)}" width="504" style="display:block;width:100%;max-width:504px;height:auto;border:0;border-radius:${opts.radius ?? 12}px;" />`;
  return `<div style="margin:24px 0;">${opts.href ? `<a href="${esc(opts.href)}" target="_blank">${img}</a>` : img}</div>`;
}

/** Points side by side (stack on phones), each under a hairline. Each item: { title, html }. */
export function featureGrid(items: Array<{ title: string; html: string }>): string {
  const cell = (it: { title: string; html: string } | undefined, left: boolean) =>
    it
      ? `<td class="e-col" width="50%" valign="top" style="padding:0 ${left ? "16px" : "0"} 22px ${left ? "0" : "16px"};"><div class="e-line" style="border-top:1px solid ${C.line};padding-top:16px;"><div class="e-title" style="font-size:15.5px;font-weight:700;color:${C.navy};margin:0 0 6px;">${esc(it.title)}</div><div class="e-muted" style="font-size:14.5px;line-height:1.6;color:${C.muted};">${it.html}</div></div></td>`
      : `<td class="e-col" width="50%"></td>`;
  const rows: string[] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(`<tr>${cell(items[i], true)}${cell(items[i + 1], false)}</tr>`);
  return `<table ${TABLE} width="100%" style="margin:14px 0 8px;">${rows.join("")}</table>`;
}

/** Plain text → escaped paragraphs (blank line = new paragraph). */
export function textParagraphs(text: string): string {
  return text
    .replace(/\r/g, "")
    .trim()
    .split(/\n{2,}/)
    .map((para) => p(esc(para).replace(/\n/g, "<br>")))
    .join("");
}

/** Sender identification for emails a company sends to its customers (GDPR / D.Lgs. 70/2003). */
export function companyIdentification(profile: { companyName?: string | null; address?: string | null; phone?: string | null; email?: string | null }): string {
  const contact = [profile.phone, profile.email].filter((x): x is string => !!x).map(esc).join(" · ");
  return [`Inviato da <strong>${esc(profile.companyName || "questa impresa")}</strong>`, profile.address ? esc(profile.address) : "", contact].filter(Boolean).join("<br/>");
}

// ── The layout ──────────────────────────────────────────────────────────────

export type LayoutBrand =
  /** PrevAI → its own users. */
  | { kind: "prevai" }
  /** A company → its customers, sent through PrevAI. */
  | { kind: "company"; name: string; logoUrl?: string | null };

export type LayoutParams = {
  /** <title> and fallback for the preheader. */
  title: string;
  /** Inbox preview line (hidden in the body). */
  preheader?: string;
  brand?: LayoutBrand;
  /** Headline: white on the navy hero (PrevAI), at the top of the body (company). */
  heading?: string;
  /** Line under the headline (plain text). */
  lead?: string;
  /** Body HTML (built with the helpers above). */
  bodyHtml: string;
  /** Main button in the PrevAI hero (campaigns); repeated at the end of the body. */
  heroCta?: { href: string; label: string };
  /** Sign-off at the bottom of the card: first line the name, the rest the role. */
  signature?: string | null;
  /** Fine print under the card (HTML). */
  footerHtml?: string;
  /** Unsubscribe link — shown in the footer when present (marketing / follow-ups). */
  unsubscribeUrl?: string | null;
  /** Hide the PrevAI links row in the footer (customer emails sent for a company). */
  hidePrevaiLinks?: boolean;
};

const DARK_CSS = `
:root { color-scheme: light dark; supported-color-schemes: light dark; }
@media (prefers-color-scheme: dark) {
  .e-page, body { background:#0b0b12 !important; }
  .e-card { background:#16161f !important; }
  .e-title, .e-title a { color:#f5f5fa !important; }
  .e-ink, .e-ink a { color:#dcdde6 !important; }
  .e-muted, .e-muted a { color:#8f90a3 !important; }
  .e-line { border-color:#2a2a38 !important; }
  .e-panel { background:#1e1e2a !important; }
  .e-accent { color:#b69cff !important; }
  .e-tone-warning { color:#ffd59a !important; }
  .e-tone-danger { color:#ffb4ab !important; }
  .e-btn-solid td { box-shadow:inset 0 0 0 1px rgba(255,255,255,.22) !important; }
  .e-btn-ghost a { color:#f5f5fa !important; border-color:#3a3a4c !important; }
  .e-avatar { background:#ffffff !important; background-image:none !important; color:#101031 !important; }
  .e-foot, .e-foot a { color:#8f90a3 !important; }
  .e-chipwrap { background:#16161f !important; }
  .e-body a:not([style*="display:inline-block"]) { color:#b69cff !important; }
}
[data-ogsc] .e-title { color:#f5f5fa !important; }
[data-ogsc] .e-ink { color:#dcdde6 !important; }
[data-ogsc] .e-muted { color:#8f90a3 !important; }
[data-ogsc] .e-accent { color:#b69cff !important; }
[data-ogsb] .e-page { background:#0b0b12 !important; }
[data-ogsb] .e-card { background:#16161f !important; }
[data-ogsb] .e-panel { background:#1e1e2a !important; }
@media only screen and (max-width:620px) {
  .e-wrap { padding:0 !important; }
  .e-round, .e-hero-img { border-radius:0 !important; }
  .e-pad { padding-left:24px !important; padding-right:24px !important; }
  .e-h1 { font-size:28px !important; }
  .e-btn { width:100% !important; }
  .e-btn td { width:100% !important; }
  .e-btn a { display:block !important; text-align:center !important; }
  .e-col { display:block !important; width:100% !important; padding:0 0 4px !important; }
}
a { color:${C.purple}; }
`;

function prevaiHero(params: LayoutParams): string {
  const img = `<tr><td class="e-hero-img e-round" bgcolor="${C.navy}" style="${fixedBg(C.navy)}font-size:0;line-height:0;border-radius:16px 16px 0 0;">
<a href="${esc(MARKET.siteUrl)}" target="_blank"><img class="e-hero-img" src="${asset("campaign-hero.png")}" width="600" alt="${esc(MARKET.brand)}" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:16px 16px 0 0;background:${C.navy};color:#ffffff;font-family:${FONT};font-size:20px;font-weight:700;line-height:100px;text-indent:48px;" /></a>
</td></tr>`;
  if (!params.heading && !params.lead && !params.heroCta) return img;
  return `${img}
<tr><td class="e-pad" bgcolor="${C.navy}" style="${fixedBg(C.navy)}padding:6px 48px 44px;font-family:${FONT};">
${params.heading ? `<h1 class="e-h1" style="margin:0;font-size:32px;line-height:1.18;font-weight:700;letter-spacing:-0.8px;color:#ffffff;">${esc(params.heading)}</h1>` : ""}
${params.lead ? `<p style="margin:${params.heading ? "14px" : "0"} 0 0;font-size:17px;line-height:1.55;color:${C.heroText};">${esc(params.lead)}</p>` : ""}
${params.heroCta ? button(params.heroCta.href, params.heroCta.label, { variant: "light" }) : ""}
</td></tr>`;
}

function companyHeader(brand: Extract<LayoutBrand, { kind: "company" }>): string {
  // Its logo on a white chip that dark mode cannot invert (any logo reads on
  // white — transparent PNGs with dark text would vanish on dark).
  const logo = emailLogoSrc(brand.logoUrl);
  const inner = logo
    ? `<img src="${logo}" alt="${esc(brand.name)}" height="44" style="display:block;height:44px;width:auto;max-width:220px;border:0;" />`
    : `<span class="e-title" style="font-family:${FONT};font-size:19px;font-weight:700;color:${C.navy};letter-spacing:-0.2px;">${esc(brand.name)}</span>`;
  // A logo gets a little white padding (it is a chip in dark mode); a plain name lines up with the body text.
  return `<tr><td class="e-chipwrap e-head e-pad e-round e-card" bgcolor="#ffffff" style="padding:32px ${logo ? "36px" : "48px"} 0;background:#ffffff;border-radius:16px 16px 0 0;">
<table ${TABLE}><tr>${logo ? `<td bgcolor="#ffffff" style="${fixedBg("#ffffff")}padding:8px 12px;border-radius:10px;">` : `<td>`}${inner}</td></tr></table>
</td></tr>`;
}

function signatureRow(signature: string): string {
  const [name = MARKET.brand, ...rest] = signature
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return `<tr><td class="e-card e-pad e-round" bgcolor="${C.card}" style="background:${C.card};padding:6px 48px 40px;border-radius:0 0 16px 16px;font-family:${FONT};">
<table ${TABLE} width="100%"><tr><td class="e-line" style="border-top:1px solid ${C.line};padding-top:24px;">
<table ${TABLE}><tr>
<td width="40" valign="middle"><div class="e-avatar" style="width:40px;height:40px;border-radius:20px;${fixedBg(C.navy)}text-align:center;font-size:16px;line-height:40px;font-weight:700;color:#ffffff;">${esc(name.charAt(0).toUpperCase())}</div></td>
<td valign="middle" style="padding-left:14px;"><div class="e-title" style="font-size:15px;font-weight:700;color:${C.navy};">${esc(name)}</div>${rest.length ? `<div class="e-muted" style="font-size:13.5px;color:${C.muted};margin-top:2px;">${rest.map(esc).join(" · ")}</div>` : ""}</td>
</tr></table>
</td></tr></table>
</td></tr>`;
}

export function layout(params: LayoutParams): string {
  const brand = params.brand ?? { kind: "prevai" };
  const pre = params.preheader ?? params.lead ?? "";
  const year = new Date().getFullYear();
  const site = MARKET.siteUrl;
  const isPrevai = brand.kind === "prevai";

  // PrevAI: headline sits in the hero. Company: in the body, under its logo.
  const bodyHeading = !isPrevai && params.heading ? `<h1 class="e-title e-h1" style="margin:0 0 14px;font-size:28px;line-height:1.2;font-weight:700;letter-spacing:-0.6px;color:${C.navy};">${esc(params.heading)}</h1>` : "";
  const bodyLead = !isPrevai && params.lead ? p(esc(params.lead), { lead: true }) : "";
  const endCta = params.heroCta ? button(params.heroCta.href, params.heroCta.label) : "";
  const hasSignature = !!params.signature?.trim();

  const link = (href: string, label: string) => `<a href="${href}" style="color:${C.muted};text-decoration:none;">${label}</a>`;
  const footLines: string[] = [];
  if (isPrevai) footLines.push(`<img src="${asset("badge.png")}" width="20" height="20" alt="${esc(MARKET.brand)}" style="display:inline-block;border:0;border-radius:5px;" />`);
  if (!params.hidePrevaiLinks) footLines.push(`${link(`${site}/dashboard`, "Dashboard")}&nbsp;&nbsp;·&nbsp;&nbsp;${link(`${site}/blog`, "Guide")}&nbsp;&nbsp;·&nbsp;&nbsp;${link(`mailto:${MARKET.supportEmail}`, "Supporto")}`);
  if (params.footerHtml) footLines.push(params.footerHtml);
  footLines.push(
    isPrevai
      ? `&copy; ${year} ${MARKET.brand} &nbsp;·&nbsp; ${link(site, MARKET.domain)}`
      : `<a href="${site}" style="text-decoration:none;color:${C.muted};"><img src="${asset("badge.png")}" width="16" height="16" alt="" style="vertical-align:-3px;border:0;border-radius:4px;" />&nbsp; Inviato con ${MARKET.brand}</a>`,
  );
  if (params.unsubscribeUrl) footLines.push(`<a href="${esc(params.unsubscribeUrl)}" style="color:${C.muted};text-decoration:underline;">Annulla l'iscrizione</a>`);

  return `<!DOCTYPE html>
<html lang="it" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta http-equiv="X-UA-Compatible" content="IE=edge" />
<meta name="color-scheme" content="light dark" />
<meta name="supported-color-schemes" content="light dark" />
<meta name="x-apple-disable-message-reformatting" />
<title>${esc(params.title)}</title>
<style>${DARK_CSS}</style>
</head>
<body class="e-page" style="margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${C.page};">${esc(pre)}${"&#8199;&#65279;&#847; ".repeat(40)}</div>
<table ${TABLE} width="100%" class="e-page" bgcolor="${C.page}" style="background:${C.page};">
<tr><td align="center" class="e-wrap" style="padding:36px 12px 28px;">
<table ${TABLE} width="600" class="e-round" style="width:100%;max-width:600px;border-radius:16px;font-family:${FONT};">
${isPrevai ? prevaiHero(params) : companyHeader(brand)}
<tr><td class="e-body e-card e-pad${hasSignature ? "" : " e-round"}" bgcolor="${C.card}" style="background:${C.card};padding:${isPrevai ? "40px" : "26px"} 48px ${hasSignature ? "8px" : "36px"};${hasSignature ? "" : "border-radius:0 0 16px 16px;"}font-family:${FONT};text-align:left;">
${bodyHeading}${bodyLead}${params.bodyHtml}${endCta}
</td></tr>
${hasSignature ? signatureRow(params.signature!) : ""}
</table>
<table ${TABLE} width="600" style="width:100%;max-width:600px;font-family:${FONT};">
<tr><td class="e-foot e-pad" align="center" style="padding:26px 40px 8px;font-size:12.5px;line-height:1.7;color:${C.muted};text-align:center;">
${footLines.map((l) => `<p style="margin:0 0 10px;">${l}</p>`).join("\n")}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
