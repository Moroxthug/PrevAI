// FUNNEL-1 (riga 82, docs/FUNNEL-PLAN.md §4): da dove arriva chi si iscrive.
// Alla prima visita il browser salva la pagina d'ingresso, il sito di
// provenienza (solo il nome) e i parametri UTM. Nient'altro: niente URL completi,
// niente identificativi. L'onboarding lo manda una volta all'API.

export const CHIAVE = "prevai_primo_contatto";
// Pagine di chi ha già un account o sta entrando: non sono un "primo contatto".
const AREE_INTERNE = /^\/(?:dashboard|onboarding|sign-in|sign-up|entra|reset-password|portal|p|i|t|sign|team-invite|studio|commercialista)(?:\/|$)/;

export interface PrimoContatto {
  pagina: string;
  provenienza?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  primaVisita: string;
}

export function leggiPrimoContatto(
  loc: { pathname: string; search: string; host: string },
  referrer: string,
  ora: Date,
): PrimoContatto | null {
  if (AREE_INTERNE.test(loc.pathname)) return null;
  const q = new URLSearchParams(loc.search);
  let provenienza: string | undefined;
  try {
    const h = referrer ? new URL(referrer).host : "";
    if (h && h !== loc.host) provenienza = h.slice(0, 200);
  } catch {
    /* referrer non valido: si ignora */
  }
  const utm = (k: string, max: number) => q.get(k)?.trim().slice(0, max) || undefined;
  return {
    pagina: loc.pathname.slice(0, 300),
    provenienza,
    utmSource: utm("utm_source", 120),
    utmMedium: utm("utm_medium", 120),
    utmCampaign: utm("utm_campaign", 160),
    primaVisita: ora.toISOString(),
  };
}

/** Alla prima visita di questo browser, salva il primo contatto. Le visite dopo non lo cambiano. */
export function registraPrimoContatto(): void {
  try {
    if (localStorage.getItem(CHIAVE)) return;
    const pc = leggiPrimoContatto(window.location, document.referrer, new Date());
    if (pc) localStorage.setItem(CHIAVE, JSON.stringify(pc));
  } catch {
    /* localStorage non disponibile (navigazione privata): nessuna attribuzione */
  }
}
