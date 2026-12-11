// FUNNEL-7 (riga 88): quali imprese vedono una richiesta. Funzione pura,
// provata da richieste.test.ts; la parte con il database sta in inoltro.ts.
//
// Prima (FUNNEL-3) la richiesta andava a max 3 imprese a turno, solo con piano
// a pagamento. Ora la vedono tutte le imprese della zona che hanno acceso
// "Ricevi richieste", con qualsiasi piano: chi non ce l'ha inclusa paga 5 € per
// prenderla (regole in @workspace/config, `costoRichiestaCents`).
import { haPrioritaRichieste } from "@workspace/config";

export type Candidata = {
  userId: string;
  attive: boolean;
  mestieri: string[];
  province: string[];
  ultimaRichiestaAt: Date | null;
  subscriptionPlan: string | null;
  subscriptionStatus: string | null;
  email: string | null;
};

/** Interruttore acceso, stesso mestiere, stessa provincia; mai l'impresa del cliente stesso. */
export function impreseInZona(candidate: Candidata[], r: { lavoro: string; provincia: string; email: string }): Candidata[] {
  const emailCliente = r.email.trim().toLowerCase();
  return candidate
    .filter((c) => c.attive && c.mestieri.includes(r.lavoro) && c.province.includes(r.provincia))
    .filter((c) => (c.email ?? "").trim().toLowerCase() !== emailCliente);
}

/** Le imprese con l'esclusiva (Su misura) fra quelle in zona. */
export function impresePrioritarie(imprese: Candidata[]): Candidata[] {
  return imprese.filter(haPrioritaRichieste);
}
