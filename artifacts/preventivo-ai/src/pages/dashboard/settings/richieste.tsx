// FUNNEL-3 (riga 84): Vendere → Richieste dei clienti. L'impresa sceglie se
// ricevere le richieste di /richiedi-preventivo/, per quali mestieri e in quali
// province. Le richieste arrivano solo con un piano a pagamento attivo (D28) e
// solo quando il servizio è aperto (D27): la sezione lo dice, non lo nasconde.
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Loader2, X } from "lucide-react";
import { PREZZI_PIANI, PROVINCE_ITALIANE, RICHIESTE_LAVORI, RICHIESTE_MAX_IMPRESE, provinceName } from "@workspace/config";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { SettingsGroup, SettingsSection, ToggleRow } from "./ui";

const API = "/api/richieste-impresa";
const CHIAVE = ["richieste-impresa"];
const MAX_PROVINCE = 10;
const PROVINCE = [...PROVINCE_ITALIANE].sort((a, b) => a.nome.localeCompare(b.nome, "it"));

type Stato = {
  attive: boolean;
  mestieri: string[];
  province: string[];
  ultimaRichiestaAt: string | null;
  pianoIdoneo: boolean;
  servizioAperto: boolean;
};

export function RichiesteSection() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<Stato>({
    queryKey: CHIAVE,
    queryFn: async () => {
      const r = await fetch(API);
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<Stato>;
    },
  });
  const [bozza, setBozza] = useState<Pick<Stato, "attive" | "mestieri" | "province"> | null>(null);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (data && !bozza) setBozza({ attive: data.attive, mestieri: data.mestieri, province: data.province });
  }, [data, bozza]);

  if (isLoading || !data || !bozza) return <SettingsSection title="Richieste dei clienti" intro="Ricevi le richieste di preventivo dei clienti della tua zona."><Skeleton className="h-48 w-full rounded-[var(--radius)]" /></SettingsSection>;

  const cambiata = bozza.attive !== data.attive || bozza.mestieri.join() !== data.mestieri.join() || bozza.province.join() !== data.province.join();
  const toggleMestiere = (slug: string) =>
    setBozza((b) => b && { ...b, mestieri: b.mestieri.includes(slug) ? b.mestieri.filter((m) => m !== slug) : [...b.mestieri, slug] });
  const aggiungiProvincia = (sigla: string) =>
    setBozza((b) => (b && sigla && !b.province.includes(sigla) && b.province.length < MAX_PROVINCE ? { ...b, province: [...b.province, sigla] } : b));
  const togliProvincia = (sigla: string) => setBozza((b) => b && { ...b, province: b.province.filter((p) => p !== sigla) });

  const salva = async () => {
    setSalvando(true);
    try {
      const r = await fetch(API, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(bozza) });
      const j = (await r.json().catch(() => null)) as (Stato & { message?: string }) | null;
      if (!r.ok || !j) throw new Error(j?.message ?? "Non siamo riusciti a salvare. Riprova.");
      qc.setQueryData(CHIAVE, j);
      setBozza({ attive: j.attive, mestieri: j.mestieri, province: j.province });
      toast({ title: "Salvato" });
    } catch (err) {
      toast({ title: "Non salvato", description: err instanceof Error ? err.message : undefined, variant: "destructive" });
    } finally {
      setSalvando(false);
    }
  };

  const nomiPiani = [PREZZI_PIANI.monthly_starter.nome, PREZZI_PIANI.monthly_clienti.nome, PREZZI_PIANI.monthly_pro.nome].join(", ");

  return (
    <SettingsSection
      title="Richieste dei clienti"
      intro={<>Chi cerca un'impresa su PrevAI descrive il lavoro e la provincia. Mandiamo la richiesta a non più di {RICHIESTE_MAX_IMPRESE} imprese di quel mestiere e di quella zona, a turno: la trovi nei Contatti, con un'email e una notifica. <a href="/imprese/richieste-clienti/">Come funziona</a></>}
    >
      {!data.servizioAperto && (
        <div className="card sgroup" role="note" style={{ padding: "14px 18px", fontSize: 14.5, lineHeight: 1.55 }}>
          <strong>Il servizio apre a breve.</strong> Puoi già scegliere mestieri e zona: le richieste arrivano da quando parte.
        </div>
      )}
      {!data.pianoIdoneo && (
        <div className="card sgroup" role="note" style={{ padding: "14px 18px", fontSize: 14.5, lineHeight: 1.55 }}>
          Le richieste dei clienti sono incluse nei piani a pagamento ({nomiPiani}), non nella prova.{" "}
          <Link href="/dashboard/settings/plan">Vedi i piani</Link>
        </div>
      )}

      <SettingsGroup>
        <ToggleRow
          label="Ricevi richieste dei clienti"
          help="Spento: non ricevi niente, anche con mestieri e zona scelti."
          checked={bozza.attive}
          onChange={(attive) => setBozza((b) => b && { ...b, attive })}
        />
      </SettingsGroup>

      <SettingsGroup title="Mestieri" desc="Le richieste di quali lavori vuoi ricevere.">
        <div className="sgroup-pad" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 8 }}>
          {RICHIESTE_LAVORI.map((l) => (
            <label key={l.slug} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
              <input type="checkbox" checked={bozza.mestieri.includes(l.slug)} onChange={() => toggleMestiere(l.slug)} />
              {l.label}
            </label>
          ))}
        </div>
      </SettingsGroup>

      <SettingsGroup title="Zona" desc={`Le province in cui lavori (fino a ${MAX_PROVINCE}).`}>
        <div className="sgroup-pad" style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {bozza.province.length === 0 && <span style={{ fontSize: 14, color: "var(--muted-mk)" }}>Nessuna provincia scelta.</span>}
            {bozza.province.map((p) => (
              <span key={p} className="badge" style={{ display: "inline-flex", gap: 6, alignItems: "center", fontSize: 13.5, padding: "4px 10px", borderRadius: 999, border: "1px solid var(--line, #e5e7eb)" }}>
                {provinceName(p)}
                <button type="button" aria-label={`Togli ${provinceName(p)}`} onClick={() => togliProvincia(p)} style={{ display: "inline-flex" }}>
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
          {bozza.province.length < MAX_PROVINCE && (
            <select aria-label="Aggiungi una provincia" className="w-full rounded-[var(--radius-sm)] border bg-white p-2.5 text-sm" style={{ maxWidth: 320 }} value="" onChange={(e) => aggiungiProvincia(e.target.value)}>
              <option value="">Aggiungi una provincia…</option>
              {PROVINCE.filter((p) => !bozza.province.includes(p.sigla)).map((p) => (
                <option key={p.sigla} value={p.sigla}>{p.nome}</option>
              ))}
            </select>
          )}
        </div>
      </SettingsGroup>

      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <button type="button" className="btn btn-navy btn-sm gap-2" onClick={salva} disabled={!cambiata || salvando}>
          {salvando && <Loader2 className="h-4 w-4 animate-spin" />} Salva
        </button>
        {data.ultimaRichiestaAt && (
          <span style={{ fontSize: 13.5, color: "var(--muted-mk)" }}>
            Ultima richiesta ricevuta: {new Date(data.ultimaRichiestaAt).toLocaleDateString("it-IT", { day: "numeric", month: "long" })}
          </span>
        )}
      </div>
    </SettingsSection>
  );
}
