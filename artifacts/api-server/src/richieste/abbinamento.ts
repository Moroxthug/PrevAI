// FUNNEL-3 (riga 84, docs/FUNNEL-PLAN.md §2): chi riceve una richiesta.
// Funzione pura, provata da richieste.test.ts; la parte con il database sta in inoltro.ts.
import { RICHIESTE_MAX_IMPRESE } from "@workspace/config";

/** Piani a pagamento (D28, scelta del titolare 2026-12-10): la prova no. */
const PIANI_A_PAGAMENTO = new Set(["monthly_starter", "monthly_clienti", "monthly_pro", "monthly_elite"]);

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

export function pianoRiceveRichieste(c: Pick<Candidata, "subscriptionPlan" | "subscriptionStatus">): boolean {
  return c.subscriptionStatus === "active" && PIANI_A_PAGAMENTO.has(c.subscriptionPlan ?? "");
}

/**
 * Le imprese che ricevono la richiesta: interruttore acceso, stesso mestiere,
 * stessa provincia, piano a pagamento attivo; mai l'impresa del cliente stesso.
 * Rotazione equa: prima chi ha ricevuto meno di recente (chi non ne ha mai
 * avute per primo); a parità decide `caso` (iniettato per i test).
 */
export function scegliImprese(
  candidate: Candidata[],
  r: { lavoro: string; provincia: string; email: string },
  caso: () => number = Math.random,
  max = RICHIESTE_MAX_IMPRESE,
): Candidata[] {
  const emailCliente = r.email.trim().toLowerCase();
  return candidate
    .filter((c) => c.attive && c.mestieri.includes(r.lavoro) && c.province.includes(r.provincia) && pianoRiceveRichieste(c))
    .filter((c) => (c.email ?? "").trim().toLowerCase() !== emailCliente)
    .map((c) => ({ c, t: c.ultimaRichiestaAt?.getTime() ?? 0, k: caso() }))
    .sort((a, b) => a.t - b.t || a.k - b.k)
    .slice(0, max)
    .map((x) => x.c);
}
