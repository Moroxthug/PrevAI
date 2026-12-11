// FUNNEL-7 (riga 88): Vendere → Richieste. Le richieste dei clienti della zona
// dell'impresa: lavoro, zona, tempi e descrizione, mai il nome né i contatti
// finché non la prende. La prima impresa che la prende la riceve, da sola:
// inclusa da Capomastro in su, 5 € con gli altri piani (Checkout di Stripe).
// Su misura vede quelle nuove in esclusiva per 2 ore.
import { useEffect, useState } from "react";
import { Link, useSearch } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { it } from "date-fns/locale";
import { Clock, Crown, Inbox, Loader2, MapPin, Settings2 } from "lucide-react";
import { PREZZI_PIANI, RICHIESTE_LAVORI, RICHIESTE_TEMPI, formatPrezzo, provinceName } from "@workspace/config";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";

type Aperta = {
  id: string;
  lavoro: string;
  provincia: string;
  cap: string | null;
  tempi: string;
  descrizione: string;
  createdAt: string;
  prioritaFino: string | null;
  disponibile: boolean;
  inPagamentoDaAltri: boolean;
};
type Presa = { id: string; lavoro: string; provincia: string; cap: string | null; nome: string; presaAt: string | null };
type Dati = {
  impostazioni: { attive: boolean; mestieri: string[]; province: string[]; costoCents: number; prezzoCents: number; priorita: boolean; prioritaOre: number; servizioAperto: boolean };
  aperte: Aperta[];
  prese: Presa[];
};

const CHIAVE = ["richieste-impresa", "elenco"];
const lavoro = (slug: string) => RICHIESTE_LAVORI.find((l) => l.slug === slug)?.label ?? slug;
const tempi = (id: string) => RICHIESTE_TEMPI.find((t) => t.id === id)?.label ?? id;
const ora = (iso: string) => new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
const zona = (r: { provincia: string; cap: string | null }) => `${provinceName(r.provincia)}${r.cap ? ` · CAP ${r.cap}` : ""}`;

export default function RichiestePage() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const search = useSearch();
  const pagata = new URLSearchParams(search).get("pagata");
  const { data, isLoading } = useQuery<Dati>({
    queryKey: CHIAVE,
    queryFn: async () => {
      const r = await fetch("/api/richieste-impresa/richieste");
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<Dati>;
    },
    // Al ritorno dal pagamento il webhook arriva in pochi secondi: si ricontrolla finché la richiesta non è tra le prese.
    refetchInterval: (q) => (pagata && !q.state.data?.prese.some((p) => p.id === pagata) ? 2500 : 60_000),
  });
  const [inCorso, setInCorso] = useState<string | null>(null);

  const appenaPresa = pagata && data?.prese.some((p) => p.id === pagata);
  useEffect(() => {
    if (appenaPresa) toast({ title: "Richiesta presa", description: "Trovi il cliente nei Contatti, con email e telefono." });
  }, [appenaPresa, toast]);

  const prendi = async (r: Aperta) => {
    setInCorso(r.id);
    try {
      const res = await fetch(`/api/richieste-impresa/richieste/${r.id}/prendi`, { method: "POST" });
      const j = (await res.json().catch(() => null)) as { esito?: string; url?: string; message?: string } | null;
      if (!res.ok || !j) throw new Error(j?.message ?? "Non siamo riusciti a prendere la richiesta. Riprova.");
      if (j.esito === "pagamento" && j.url) {
        window.location.href = j.url;
        return;
      }
      toast({ title: "Richiesta presa", description: "Trovi il cliente nei Contatti, con email e telefono. Chiamalo presto." });
    } catch (err) {
      toast({ title: "Non presa", description: err instanceof Error ? err.message : undefined, variant: "destructive" });
    } finally {
      setInCorso(null);
      void qc.invalidateQueries({ queryKey: CHIAVE });
    }
  };

  const imp = data?.impostazioni;
  const daImpostare = imp && (!imp.attive || imp.mestieri.length === 0 || imp.province.length === 0);

  return (
    <div className="animate-in fade-in duration-300">
      <div className="page-head">
        <div>
          <h1>Richieste dei clienti</h1>
          <p className="sub">I clienti della tua zona che cercano un'impresa. La prima che prende una richiesta riceve i contatti del cliente, da sola.</p>
        </div>
        <div className="head-actions">
          <Link href="/dashboard/settings/richieste" className="btn btn-outline-navy btn-sm gap-2">
            <Settings2 className="h-4 w-4" aria-hidden="true" /> Mestieri e zona
          </Link>
        </div>
      </div>

      {imp && (
        <div className="card" role="note" style={{ padding: "14px 18px", fontSize: 14.5, lineHeight: 1.55, marginBottom: 16, display: "flex", gap: 12, alignItems: "flex-start" }}>
          {imp.priorita ? <Crown className="h-5 w-5 shrink-0" style={{ color: "var(--purple, #6d28d9)", marginTop: 2 }} aria-hidden="true" /> : <Inbox className="h-5 w-5 shrink-0" style={{ marginTop: 2 }} aria-hidden="true" />}
          <div>
            {imp.priorita ? (
              <>Con {PREZZI_PIANI.monthly_elite.nome} le richieste sono incluse e quelle nuove le vedi <strong>in esclusiva per {imp.prioritaOre} ore</strong>.</>
            ) : imp.costoCents === 0 ? (
              <>Con il tuo piano le richieste sono <strong>incluse</strong>. Le imprese {PREZZI_PIANI.monthly_elite.nome} vedono quelle nuove {imp.prioritaOre} ore prima.</>
            ) : (
              <>Prendere una richiesta costa <strong>{formatPrezzo(imp.costoCents)}</strong>, solo quando la prendi. Con {PREZZI_PIANI.monthly_pro.nome} e {PREZZI_PIANI.monthly_elite.nome} sono incluse. <Link href="/dashboard/settings/plan">Vedi i piani</Link></>
            )}
          </div>
        </div>
      )}

      {isLoading || !data ? (
        <div style={{ display: "grid", gap: 12 }}>
          {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-40 w-full rounded-[16px]" />)}
        </div>
      ) : daImpostare ? (
        <div className="card text-center" style={{ padding: "48px 24px" }}>
          <Inbox className="h-8 w-8 mx-auto mb-3 text-slate-400" aria-hidden="true" />
          <p style={{ fontWeight: 600, marginBottom: 6 }}>Scegli mestieri e zona per vedere le richieste</p>
          <p className="text-slate-500" style={{ fontSize: 14.5, marginBottom: 16 }}>Ti mostriamo solo le richieste dei lavori che fai, nelle province in cui lavori.</p>
          <Link href="/dashboard/settings/richieste" className="btn btn-navy btn-sm">Imposta mestieri e zona</Link>
        </div>
      ) : (
        <>
          <h2 style={{ fontSize: 15, fontWeight: 600, margin: "4px 0 10px" }}>Da prendere <span className="chip chip-grey" style={{ marginLeft: 6 }}>{data.aperte.length}</span></h2>
          {data.aperte.length === 0 ? (
            <div className="card text-center text-slate-500" style={{ padding: "40px 24px", fontSize: 14.5 }}>
              {data.impostazioni.servizioAperto ? "Per ora nessuna richiesta aperta nella tua zona. Ti avvisiamo per email appena ne arriva una." : "Il servizio apre a breve: le richieste della tua zona compariranno qui."}
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 }}>
              {data.aperte.map((r) => {
                const bloccata = !r.disponibile || r.inPagamentoDaAltri;
                return (
                  <article key={r.id} className="card" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
                      <h3 style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.3 }}>{lavoro(r.lavoro)}</h3>
                      {r.prioritaFino && new Date(r.prioritaFino) > new Date() && (
                        <span className="chip chip-purple" style={{ whiteSpace: "nowrap" }}>
                          {data.impostazioni.priorita ? `Esclusiva fino alle ${ora(r.prioritaFino)}` : `Su misura fino alle ${ora(r.prioritaFino)}`}
                        </span>
                      )}
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 12, fontSize: 13.5, color: "var(--muted-mk)" }}>
                      <span style={{ display: "inline-flex", gap: 4, alignItems: "center" }}><MapPin className="h-3.5 w-3.5" aria-hidden="true" />{zona(r)}</span>
                      <span style={{ display: "inline-flex", gap: 4, alignItems: "center" }}><Clock className="h-3.5 w-3.5" aria-hidden="true" />{tempi(r.tempi)}</span>
                      <span>{formatDistanceToNow(new Date(r.createdAt), { addSuffix: true, locale: it })}</span>
                    </div>
                    <p style={{ fontSize: 14.5, lineHeight: 1.55, whiteSpace: "pre-line", flex: 1 }}>{r.descrizione}</p>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, borderTop: "1px solid var(--line, #e5e7eb)", paddingTop: 12 }}>
                      <span style={{ fontSize: 13, color: "var(--muted-mk)" }}>
                        {!r.disponibile && r.prioritaFino
                          ? `Puoi prenderla dalle ${ora(r.prioritaFino)}`
                          : r.inPagamentoDaAltri
                            ? "Un'altra impresa la sta prendendo"
                            : "Nome e contatti dopo averla presa"}
                      </span>
                      <button type="button" className="btn btn-navy btn-sm gap-2" disabled={bloccata || inCorso !== null} onClick={() => prendi(r)}>
                        {inCorso === r.id && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                        {data.impostazioni.costoCents === 0 ? "Prendo io" : `Prendo io · ${formatPrezzo(data.impostazioni.costoCents)}`}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {data.prese.length > 0 && (
            <>
              <h2 style={{ fontSize: 15, fontWeight: 600, margin: "24px 0 10px" }}>Prese da te <span className="chip chip-green" style={{ marginLeft: 6 }}>{data.prese.length}</span></h2>
              <div className="card" style={{ padding: 0 }}>
                {data.prese.map((p, i) => (
                  <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "12px 18px", borderTop: i ? "1px solid var(--line, #e5e7eb)" : undefined, fontSize: 14.5 }}>
                    <div>
                      <strong>{p.nome}</strong> · {lavoro(p.lavoro)}
                      <div style={{ fontSize: 13, color: "var(--muted-mk)" }}>{zona(p)}{p.presaAt ? ` · presa ${formatDistanceToNow(new Date(p.presaAt), { addSuffix: true, locale: it })}` : ""}</div>
                    </div>
                    <Link href="/dashboard/leads" className="btn btn-outline-navy btn-sm">Nei contatti</Link>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
