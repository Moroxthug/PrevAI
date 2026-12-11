import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { RICHIESTE_LAVORI, provinceName } from "@workspace/config";

// FUNNEL-6 (riga 87): pannello staff — il funnel in numeri. Da dove arriva chi
// si iscrive, le richieste dei clienti finali, quanto le imprese le lavorano e
// cosa fanno le email di recupero. Solo conteggi (GET /api/admin/funnel).

type Conteggio = { chiave: string; richieste: number };
type Rapporto = {
  giorni: number;
  iscrizioni: { totale: number; conAttribuzione: number; perPagina: Array<{ pagina: string; iscritti: number; conPreventivo: number; paganti: number }>; perProvenienza: Conteggio[] };
  richieste: { totale: number; perStato: Conteggio[]; perProvincia: Conteggio[]; perLavoro: Conteggio[]; perOrigine: Conteggio[]; inAttesaAvvisami: number };
  risposte: { lead: number; lavorati: number; perImpresa: Array<{ userId: string; impresa: string | null; ricevute: number; lavorate: number }> };
  incassi: { pagate: number; rimborsate: number; incassoCents: number };
  recupero: Array<{ sequenza: string; passo: number; inviate: number; poiPreventivo: number }>;
};

const PERIODI = [7, 30, 90] as const;
const STATI: Record<string, string> = { nuova: "In lavorazione", aperta: "Da prendere", presa: "Prese", senza_imprese: "Senza imprese" };
const EMAIL_RECUPERO: Record<string, string> = {
  "primo_preventivo-1": "Senza preventivo · giorno 1",
  "primo_preventivo-2": "Senza preventivo · giorno 4",
  "primo_preventivo-3": "Senza preventivo · giorno 10",
  "zona-1": "Prova senza zona · giorno 2",
};
const lavoro = (slug: string) => RICHIESTE_LAVORI.find((l) => l.slug === slug)?.label ?? slug;
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "—");
const num = (v: number) => v.toLocaleString("it-IT");

function Kpi({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-2xl font-bold text-slate-800 tabular-nums">{value}</p>
      {note && <p className="text-xs text-slate-400 mt-0.5">{note}</p>}
    </div>
  );
}

function Card({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm">
      <h3 className="text-sm font-bold text-slate-800">{title}</h3>
      {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Vuoto({ children }: { children: ReactNode }) {
  return <p className="text-sm text-slate-500">{children}</p>;
}

/** Elenco con barre orizzontali, la più lunga = 100%. */
function Barre({ righe, etichetta }: { righe: Conteggio[]; etichetta?: (k: string) => string }) {
  const max = Math.max(1, ...righe.map((r) => r.richieste));
  return (
    <ul className="space-y-2.5">
      {righe.map((r) => (
        <li key={r.chiave}>
          <div className="flex justify-between gap-3 text-xs">
            <span className="text-slate-700 truncate" title={etichetta ? etichetta(r.chiave) : r.chiave}>{etichetta ? etichetta(r.chiave) : r.chiave}</span>
            <span className="tabular-nums font-semibold text-slate-800">{num(r.richieste)}</span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-100 mt-1 overflow-hidden">
            <div className="h-full rounded-full bg-navy-600" style={{ width: `${(r.richieste / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function AdminFunnel() {
  const [giorni, setGiorni] = useState<number>(30);
  const q = useQuery({
    queryKey: ["admin", "funnel", giorni],
    queryFn: async () => {
      const res = await fetch(`/api/admin/funnel?giorni=${giorni}`, { credentials: "include" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as Rapporto;
    },
  });
  const r = q.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-800">Funnel</h2>
          <p className="text-xs text-slate-500">Da dove arriva chi si iscrive, le richieste dei clienti, quanto le imprese le lavorano e cosa fanno le email di recupero.</p>
        </div>
        <div role="radiogroup" aria-label="Periodo" className="flex gap-1 bg-slate-100 rounded-lg p-1">
          {PERIODI.map((g) => (
            <button
              key={g}
              type="button"
              role="radio"
              aria-checked={giorni === g}
              onClick={() => setGiorni(g)}
              className={`px-3 py-1 text-xs font-semibold rounded-md ${giorni === g ? "bg-white text-slate-800 shadow-sm" : "text-slate-500"}`}
            >
              {g} giorni
            </button>
          ))}
        </div>
      </div>

      {q.isError && <p className="text-sm text-red-600">{(q.error as Error).message}</p>}
      {q.isLoading && <p className="text-sm text-slate-500">Caricamento…</p>}

      {r && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Kpi label="Iscritti" value={num(r.iscrizioni.totale)} note={`${pct(r.iscrizioni.conAttribuzione, r.iscrizioni.totale)} con pagina d'ingresso`} />
            <Kpi label="Richieste dei clienti" value={num(r.richieste.totale)} note={r.richieste.inAttesaAvvisami ? `${num(r.richieste.inAttesaAvvisami)} in attesa di un'impresa` : undefined} />
            <Kpi label="Prese dalle imprese" value={num(r.risposte.lead)} note={r.incassi.pagate ? `${num(r.incassi.pagate)} a pagamento · ${(r.incassi.incassoCents / 100).toLocaleString("it-IT", { style: "currency", currency: "EUR" })}${r.incassi.rimborsate ? ` · ${num(r.incassi.rimborsate)} rimborsate` : ""}` : "nessuna a pagamento"} />
            <Kpi label="Lavorate dalle imprese" value={pct(r.risposte.lavorati, r.risposte.lead)} note={r.risposte.lead ? `${num(r.risposte.lavorati)} su ${num(r.risposte.lead)}` : undefined} />
          </div>

          <Card title="Iscrizioni per pagina d'ingresso" sub="La prima pagina vista prima di iscriversi. Solo chi si è iscritto dopo il 10/12/2026 ha la pagina registrata.">
            {r.iscrizioni.perPagina.length === 0 ? (
              <Vuoto>Nessuna iscrizione con pagina d'ingresso nel periodo.</Vuoto>
            ) : (
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Iscrizioni per pagina d'ingresso">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500">
                      <th className="py-2 pr-4">Pagina</th>
                      <th className="py-2 pr-4 text-right">Iscritti</th>
                      <th className="py-2 pr-4 text-right">Primo preventivo</th>
                      <th className="py-2 text-right">Pagano</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.iscrizioni.perPagina.map((x) => (
                      <tr key={x.pagina} className="border-t border-slate-100">
                        <td className="py-2 pr-4 font-mono text-xs text-slate-700 break-all">{x.pagina}</td>
                        <td className="py-2 pr-4 text-right tabular-nums font-semibold">{num(x.iscritti)}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{num(x.conPreventivo)} <span className="text-xs text-slate-400">{pct(x.conPreventivo, x.iscritti)}</span></td>
                        <td className="py-2 text-right tabular-nums">{num(x.paganti)} <span className="text-xs text-slate-400">{pct(x.paganti, x.iscritti)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card title="Siti di provenienza" sub="Il sito da cui è arrivato chi si è iscritto.">
              {r.iscrizioni.perProvenienza.length ? <Barre righe={r.iscrizioni.perProvenienza} /> : <Vuoto>Nessun dato nel periodo.</Vuoto>}
            </Card>
            <Card title="Email di recupero" sub="Inviate nel periodo e quanti, dopo l'email, hanno fatto il primo preventivo.">
              {r.recupero.length === 0 ? (
                <Vuoto>Nessuna email di recupero nel periodo. Partono per chi si iscrive dall'11/12/2026.</Vuoto>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500">
                      <th className="py-2 pr-4">Email</th>
                      <th className="py-2 pr-4 text-right">Inviate</th>
                      <th className="py-2 text-right">Poi un preventivo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.recupero.map((x) => (
                      <tr key={`${x.sequenza}-${x.passo}`} className="border-t border-slate-100">
                        <td className="py-2 pr-4 text-slate-700">{EMAIL_RECUPERO[`${x.sequenza}-${x.passo}`] ?? `${x.sequenza} ${x.passo}`}</td>
                        <td className="py-2 pr-4 text-right tabular-nums font-semibold">{num(x.inviate)}</td>
                        <td className="py-2 text-right tabular-nums">{num(x.poiPreventivo)} <span className="text-xs text-slate-400">{pct(x.poiPreventivo, x.inviate)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          </div>

          <Card title="Richieste dei clienti" sub="Dal modulo /richiedi-preventivo/. Si cancellano dopo 90 giorni: oltre non si contano.">
            {r.richieste.totale === 0 ? (
              <Vuoto>Nessuna richiesta nel periodo. Il servizio si apre con la decisione D27.</Vuoto>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <div><p className="text-xs font-semibold text-slate-500 mb-3">Stato</p><Barre righe={r.richieste.perStato} etichetta={(k) => STATI[k] ?? k} /></div>
                <div><p className="text-xs font-semibold text-slate-500 mb-3">Provincia</p><Barre righe={r.richieste.perProvincia} etichetta={provinceName} /></div>
                <div><p className="text-xs font-semibold text-slate-500 mb-3">Lavoro</p><Barre righe={r.richieste.perLavoro} etichetta={lavoro} /></div>
                <div><p className="text-xs font-semibold text-slate-500 mb-3">Pagina d'origine</p><Barre righe={r.richieste.perOrigine} /></div>
              </div>
            )}
          </Card>

          <Card title="Risposta delle imprese" sub="Le richieste prese da ogni impresa. Lavorata = contattato, preventivo fatto o vinto.">
            {r.risposte.perImpresa.length === 0 ? (
              <Vuoto>Nessuna richiesta girata alle imprese nel periodo.</Vuoto>
            ) : (
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Risposta delle imprese">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500">
                      <th className="py-2 pr-4">Impresa</th>
                      <th className="py-2 pr-4 text-right">Prese</th>
                      <th className="py-2 text-right">Lavorate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.risposte.perImpresa.map((x) => (
                      <tr key={x.userId} className="border-t border-slate-100">
                        <td className="py-2 pr-4 font-semibold text-slate-700">{x.impresa ?? x.userId}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{num(x.ricevute)}</td>
                        <td className="py-2 text-right tabular-nums">{num(x.lavorate)} <span className="text-xs text-slate-400">{pct(x.lavorate, x.ricevute)}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
