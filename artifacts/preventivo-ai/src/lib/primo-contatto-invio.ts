// FUNNEL-1: l'invio sta in un file a parte, così main.tsx (caricato su ogni pagina) porta solo la registrazione.
import { CHIAVE } from "./primo-contatto";

const INVIATO = "prevai_primo_contatto_inviato";

/** Dopo l'iscrizione: manda il primo contatto una volta sola. Gli errori non bloccano nulla. */
export async function inviaPrimoContatto(base: string): Promise<void> {
  try {
    if (localStorage.getItem(INVIATO)) return;
    const raw = localStorage.getItem(CHIAVE);
    if (!raw) return;
    const r = await fetch(`${base}/api/attribuzione`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: raw,
    });
    if (r.ok || r.status === 400) localStorage.setItem(INVIATO, "1");
  } catch {
    /* rete assente: riprova al prossimo onboarding */
  }
}
