// MOTORE-2 (riga 92) — da dove viene il prezzo di ogni voce. Sotto la descrizione
// una riga sola: «Listino: …», «I tuoi preventivi: …», «Prezzario …», oppure
// «Stima dell'IA: da controllare». Nella colonna una scheda con il conto per
// fonte e gli avvisi sulle misure. Lo vede solo chi lavora al preventivo: la
// fonte sta in una rotta a parte, non nel preventivo, quindi non può finire
// nel PDF né nella pagina del cliente.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { EyeOff, TriangleAlert } from "lucide-react";
import { apiRequest as req } from "@/lib/jobs-api";
import { useLanguage } from "@/i18n/LanguageContext";
import { formatEur } from "@/lib/money";
import { cn } from "@/lib/utils";

type LineSourceKind = "dettato" | "listino" | "storico" | "zona" | "prezzario" | "documento" | "ia" | "totale" | "modificato" | "manuale";

export type LineSourceDto = {
  ci: number;
  vi: number;
  kind: LineSourceKind;
  label: string | null;
  proposedUnitPrice: number | null;
  check: boolean;
};

type PriceSourcesDto = {
  available: boolean;
  lines: LineSourceDto[];
  counts: Partial<Record<LineSourceKind, number>>;
  toCheck: number;
  warnings: { code: string; text: string; ci: number | null; vi: number | null }[];
};

type T = (key: string) => string;

type Lines = { voci?: { descrizione: string; um: string; quantita: number; prezzoUnitario: number }[] | null }[];

/** Cambia quando cambiano le voci (testo, unità, quantità, prezzo), non quando cambia il resto del preventivo. */
function linesVersion(capitoli: Lines | null | undefined): string {
  const s = JSON.stringify((capitoli ?? []).map((c) => (c.voci ?? []).map((v) => [v.descrizione, v.um, v.quantita, v.prezzoUnitario])));
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${s.length}:${h}`;
}

/** Chi rifà il preventivo con l'IA le invalida: le voci possono tornare uguali con una fonte diversa. */
export const priceSourcesKey = (quoteId: string) => ["quote-price-sources", quoteId] as const;

/**
 * Le fonti dei prezzi di un preventivo. Si rileggono da sole quando cambiano
 * le voci (salvataggio, riprezzo, rigenerazione); cambiare modello del PDF o
 * il cliente non le tocca, così le righe non spariscono e ricompaiono.
 */
export function usePriceSources(quoteId: string | undefined, capitoli: Lines | null | undefined, enabled: boolean) {
  const version = useMemo(() => linesVersion(capitoli), [capitoli]);
  const query = useQuery({
    queryKey: [...priceSourcesKey(quoteId ?? ""), version],
    queryFn: () => req<PriceSourcesDto>(`/api/quotes/${quoteId}/price-sources`),
    enabled: enabled && !!quoteId,
    retry: false,
    staleTime: 60_000,
  });
  const data = enabled && query.data?.available ? query.data : null;
  const byLine = useMemo(() => new Map((data?.lines ?? []).map((l) => [`${l.ci}:${l.vi}`, l] as const)), [data]);
  return { data, sourceOf: (ci: number, vi: number) => byLine.get(`${ci}:${vi}`) };
}

/** La riga sotto la descrizione: cosa dire e se è da guardare. */
function sourceNote(src: LineSourceDto, t: T): { text: string; warn: boolean } {
  switch (src.kind) {
    case "ia": return { text: t("dashboard.priceSources.ia"), warn: true };
    case "modificato": return { text: src.proposedUnitPrice === null ? t("dashboard.priceSources.manual") : t("dashboard.priceSources.changed").replace("{price}", formatEur(src.proposedUnitPrice)), warn: false };
    case "manuale": return { text: t("dashboard.priceSources.manual"), warn: false };
    case "totale": return { text: t("dashboard.priceSources.target"), warn: false };
    case "dettato": return { text: t("dashboard.priceSources.dictated"), warn: false };
    case "documento": return { text: t("dashboard.priceSources.document"), warn: false };
    default: {
      const base = src.label ?? (src.kind === "listino" ? t("dashboard.priceSources.catalog") : src.kind === "storico" ? t("dashboard.priceSources.history") : src.kind === "zona" ? t("dashboard.priceSources.zone") : t("dashboard.priceSources.official"));
      return src.check ? { text: `${base} · ${t("dashboard.priceSources.similar")}`, warn: true } : { text: base, warn: false };
    }
  }
}

/**
 * La fonte di una voce mentre la si modifica: un prezzo cambiato rispetto a
 * quello salvato è «cambiato da te» subito, senza aspettare il salvataggio.
 * `savedUnitPrice` è il prezzo che la voce aveva entrando in modifica.
 */
export function liveSource(src: LineSourceDto | undefined, savedUnitPrice: number | undefined, unitPrice: number): LineSourceDto | undefined {
  if (!src || savedUnitPrice === undefined || Math.abs(unitPrice - savedUnitPrice) < 0.005) return src;
  if (src.kind === "manuale" || src.kind === "modificato") return src;
  return { ...src, kind: "modificato", label: null, check: false, proposedUnitPrice: savedUnitPrice };
}

export function SourceNote({ src }: { src: LineSourceDto | undefined }) {
  const { t } = useLanguage();
  if (!src) return null;
  const note = sourceNote(src, t);
  return (
    <span className={cn("src-note", note.warn && "warn")} data-testid="line-source" data-source={src.kind}>
      {note.warn && <TriangleAlert aria-hidden="true" />}
      {note.text}
    </span>
  );
}

const voci = (n: number, t: T) => (n === 1 ? t("dashboard.priceSources.oneLine") : t("dashboard.priceSources.nLines").replace("{n}", String(n)));

export function PriceSourcesCard({ data }: { data: PriceSourcesDto | null }) {
  const { t } = useLanguage();
  if (!data || data.lines.length === 0) return null;
  const c = data.counts;
  const yours = (c.modificato ?? 0) + (c.manuale ?? 0);
  const estimates = c.ia ?? 0;
  const similar = data.toCheck - estimates;
  const rows: { key: string; label: string; n: number; warn?: boolean }[] = [
    { key: "dettato", label: t("dashboard.priceSources.rowDictated"), n: c.dettato ?? 0 },
    { key: "listino", label: t("dashboard.priceSources.rowCatalog"), n: c.listino ?? 0 },
    { key: "storico", label: t("dashboard.priceSources.rowHistory"), n: c.storico ?? 0 },
    { key: "zona", label: t("dashboard.priceSources.rowZone"), n: c.zona ?? 0 },
    { key: "prezzario", label: t("dashboard.priceSources.rowOfficial"), n: c.prezzario ?? 0 },
    { key: "documento", label: t("dashboard.priceSources.rowDocument"), n: c.documento ?? 0 },
    { key: "totale", label: t("dashboard.priceSources.rowTarget"), n: c.totale ?? 0 },
    { key: "tuoi", label: t("dashboard.priceSources.rowYours"), n: yours },
    { key: "ia", label: t("dashboard.priceSources.rowEstimates"), n: estimates, warn: true },
  ].filter((r) => r.n > 0);

  return (
    <section className="card" data-testid="price-sources-card">
      <div className="card-head">
        <div>
          <h2 className="flex items-center gap-2"><EyeOff className="h-4 w-4" style={{ color: "var(--faint)" }} /> {t("dashboard.priceSources.title")}</h2>
          <p className="sub">{t("dashboard.priceSources.subtitle")}</p>
        </div>
      </div>
      <div>
        {rows.map((r) => (
          <div key={r.key} className={cn("fu-row src-row", r.warn && "warn")} data-source={r.key}>
            <b className="min-w-0 flex-1">{r.label}</b>
            <span>{voci(r.n, t)}</span>
          </div>
        ))}
      </div>
      {(similar > 0 || data.warnings.length > 0) && (
        <ul className="src-warn" aria-label={t("dashboard.priceSources.warnings")}>
          {similar > 0 && <li><TriangleAlert aria-hidden="true" /> <span>{(similar === 1 ? t("dashboard.priceSources.similarOne") : t("dashboard.priceSources.similarMany")).replace("{n}", String(similar))}</span></li>}
          {data.warnings.map((w, i) => <li key={`${w.code}-${i}`}><TriangleAlert aria-hidden="true" /> <span>{w.text}</span></li>)}
        </ul>
      )}
      {estimates > 0 && (
        <div className="card-foot">
          <span className="text-sm" style={{ color: "var(--muted-mk)", fontWeight: 600 }}>{t("dashboard.priceSources.estimateHint")}</span>
          <Link href="/dashboard/catalog" className="btn btn-sm btn-outline-navy">{t("dashboard.priceSources.openCatalog")}</Link>
        </div>
      )}
    </section>
  );
}
