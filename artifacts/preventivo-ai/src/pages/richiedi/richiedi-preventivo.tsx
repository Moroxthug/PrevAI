// FUNNEL-2 (riga 83, docs/FUNNEL-PLAN.md §2): il cliente finale descrive il
// lavoro; le imprese della sua provincia lo vedono senza i contatti e la prima che lo prende lo chiama (FUNNEL-7).
// Finché il servizio è chiuso (D27, l'API lo dice in /public/richieste/stato)
// la pagina non mostra il modulo: rimanda alle guide e ai calcolatori.
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { CheckCircle2, Loader2 } from "lucide-react";
import {
  PROVINCE_ITALIANE,
  RICHIESTE_AVVISAMI_TESTO,
  RICHIESTE_CONSENSO_TESTO,
  RICHIESTE_LAVORI,
  RICHIESTE_TEMPI,
  isRichiestaLavoro,
} from "@workspace/config";
import { PublicLayout } from "@/components/layout/public-layout";
import { SeoHead } from "@/components/seo-head";
import { Input } from "@/components/ui/input";
import { PATHS } from "@/data/sitemap-routes";

const API = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/public/richieste`;
const PROVINCE = [...PROVINCE_ITALIANE].sort((a, b) => a.nome.localeCompare(b.nome, "it"));
const SELECT = "w-full rounded-[var(--radius-sm)] border bg-white p-2.5 text-sm";

type Stato = { aperte: boolean; consensoVersione: string } | null;

function lavoroIniziale(): string {
  if (typeof window === "undefined") return "";
  const v = new URLSearchParams(window.location.search).get("lavoro");
  return isRichiestaLavoro(v) ? v : "";
}

export default function RichiediPreventivoPage() {
  const [servizio, setServizio] = useState<Stato>(null);
  const [errStato, setErrStato] = useState(false);
  useEffect(() => {
    fetch(`${API}/stato`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: Stato) => setServizio(j))
      .catch(() => setErrStato(true));
  }, []);

  return (
    <PublicLayout>
      <SeoHead
        title="Richiedi un preventivo a imprese della tua zona | PrevAI"
        description="Descrivi il lavoro: lo vedono le imprese della tua provincia che fanno quel mestiere, e una sola ti chiama. Gratis, senza impegno."
        canonical="https://prevai.it/richiedi-preventivo/"
        noIndex
      />
      <header className="wrap" style={{ maxWidth: 700, paddingBlock: "clamp(40px, 6vw, 72px) clamp(16px, 2vw, 24px)", textAlign: "center" }}>
        <h1 className="h2" style={{ marginBottom: 14 }}>Richiedi un preventivo</h1>
        <p style={{ fontSize: 17, color: "var(--muted-mk)", lineHeight: 1.6 }}>
          Descrivi il lavoro. Lo vedono le imprese della tua provincia che fanno quel mestiere, senza il tuo nome né i tuoi contatti: la prima che lo prende ti chiama, e solo lei. Gratis e senza impegno.
        </p>
        <p style={{ marginTop: 12, fontSize: 14 }}>
          <a href="/imprese/richieste-clienti/" style={{ color: "var(--muted-mk)", textDecoration: "underline", textUnderlineOffset: 3 }}>Sei un'impresa? Ricevi queste richieste</a>
        </p>
      </header>
      <section className="sec" style={{ paddingBlock: "clamp(8px, 2vw, 24px) clamp(48px, 6vw, 80px)" }}>
        <div className="wrap" style={{ maxWidth: 700 }}>
          {servizio?.aperte ? (
            <Modulo consensoVersione={servizio.consensoVersione} />
          ) : servizio || errStato ? (
            <InArrivo />
          ) : (
            <p role="status" style={{ textAlign: "center", color: "var(--muted-mk)" }}>
              <Loader2 className="inline h-5 w-5 animate-spin" aria-label="Caricamento" />
            </p>
          )}
        </div>
      </section>
    </PublicLayout>
  );
}

function InArrivo() {
  return (
    <div className="card" style={{ padding: "clamp(20px, 3vw, 32px)" }}>
      <h2 className="h2" style={{ fontSize: "clamp(1.3rem, 2vw, 1.6rem)", marginBottom: 8 }}>Stiamo per aprire</h2>
      <p style={{ fontSize: 15.5, color: "var(--muted-mk)", lineHeight: 1.6, marginBottom: 20 }}>
        Le richieste ai professionisti della tua zona non sono ancora attive. Intanto puoi capire quanto costa il lavoro e come leggere i preventivi che ricevi.
      </p>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <a className="btn btn-navy" href="/blog/come-confrontare-preventivi-ristrutturazione/">Come confrontare i preventivi</a>
        <a className="btn btn-outline-navy" href="/strumenti/">Calcolatori gratuiti</a>
      </div>
    </div>
  );
}

const VUOTO = { lavoro: "", provincia: "", cap: "", descrizione: "", tempi: "", nome: "", email: "", telefono: "", sitoWeb: "" };

function Modulo({ consensoVersione }: { consensoVersione: string }) {
  const [form, setForm] = useState({ ...VUOTO, lavoro: lavoroIniziale() });
  const [consenso, setConsenso] = useState(false);
  const [avvisami, setAvvisami] = useState(false);
  const [stato, setStato] = useState<"idle" | "sending" | "sent">("idle");
  const [errore, setErrore] = useState<string | null>(null);
  const campo = (k: keyof typeof VUOTO) => ({
    value: form[k],
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value })),
  });

  const invia = async (e: FormEvent) => {
    e.preventDefault();
    setStato("sending");
    setErrore(null);
    try {
      const r = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          consenso,
          consensoVersione,
          avvisami,
          paginaOrigine: typeof document !== "undefined" && document.referrer.startsWith(window.location.origin) ? new URL(document.referrer).pathname : undefined,
        }),
      });
      if (!r.ok) {
        const j = (await r.json().catch(() => null)) as { message?: string; error?: string } | null;
        throw new Error(
          j?.message ?? (j?.error === "INVALID" ? "Controlla i campi: la descrizione deve avere almeno 20 caratteri." : "Non siamo riusciti a inviare. Riprova tra poco."),
        );
      }
      setStato("sent");
    } catch (err) {
      setStato("idle");
      setErrore(err instanceof Error ? err.message : "Non siamo riusciti a inviare. Riprova tra poco.");
    }
  };

  if (stato === "sent") {
    return (
      <div className="card" style={{ padding: "clamp(20px, 3vw, 32px)" }} role="status">
        <p style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 700, color: "var(--navy)", fontSize: 18, marginBottom: 8 }}>
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" /> Richiesta inviata
        </p>
        <p style={{ fontSize: 15.5, color: "var(--muted-mk)", lineHeight: 1.6 }}>
          Ti abbiamo mandato un'email di conferma con il link per cancellarla quando vuoi. Quando un'impresa la prende, ti scriviamo chi è: ti chiamerà solo lei. Prima di firmare, leggi{" "}
          <a href="/blog/come-confrontare-preventivi-ristrutturazione/">come confrontare i preventivi</a>.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={invia} className="card" style={{ padding: "clamp(20px, 3vw, 32px)", display: "grid", gap: 14 }}>
      <label className="text-sm font-medium">Che lavoro devi fare?
        <select required className={SELECT} {...campo("lavoro")}>
          <option value="">Scegli…</option>
          {RICHIESTE_LAVORI.map((l) => <option key={l.slug} value={l.slug}>{l.label}</option>)}
        </select>
      </label>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="text-sm font-medium">Provincia
          <select required className={SELECT} {...campo("provincia")}>
            <option value="">Scegli…</option>
            {PROVINCE.map((p) => <option key={p.sigla} value={p.sigla}>{p.nome}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">CAP (facoltativo)<Input inputMode="numeric" pattern="\d{5}" maxLength={5} autoComplete="postal-code" {...campo("cap")} /></label>
      </div>
      <label className="text-sm font-medium">Descrivi il lavoro
        <textarea
          required
          minLength={20}
          maxLength={3000}
          rows={5}
          className="w-full rounded-[var(--radius-sm)] border p-3 text-sm"
          placeholder="Es. tinteggiare un appartamento di 80 mq: tre camere, soggiorno e corridoio. Pareti in buono stato."
          aria-describedby="descrizione-nota"
          {...campo("descrizione")}
        />
        <span id="descrizione-nota" style={{ display: "block", fontWeight: 400, fontSize: 13, color: "var(--muted-mk)", marginTop: 4 }}>
          Le imprese leggono la descrizione prima di prendere la richiesta: non scrivere qui nome, indirizzo o telefono.
        </span>
      </label>
      <label className="text-sm font-medium">Quando?
        <select required className={SELECT} {...campo("tempi")}>
          <option value="">Scegli…</option>
          {RICHIESTE_TEMPI.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </label>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="text-sm font-medium">Nome e cognome<Input required minLength={2} maxLength={120} autoComplete="name" {...campo("nome")} /></label>
        <label className="text-sm font-medium">Email<Input required type="email" maxLength={200} autoComplete="email" {...campo("email")} /></label>
      </div>
      <label className="text-sm font-medium">Telefono (facoltativo)<Input type="tel" maxLength={40} autoComplete="tel" {...campo("telefono")} /></label>
      <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: -9999 }} {...campo("sitoWeb")} />
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 14, lineHeight: 1.5 }}>
        <input type="checkbox" required checked={consenso} onChange={(e) => setConsenso(e.target.checked)} style={{ marginTop: 3 }} />
        <span>{RICHIESTE_CONSENSO_TESTO}</span>
      </label>
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 14, lineHeight: 1.5, color: "var(--muted-mk)" }}>
        <input type="checkbox" checked={avvisami} onChange={(e) => setAvvisami(e.target.checked)} style={{ marginTop: 3 }} />
        <span>{RICHIESTE_AVVISAMI_TESTO}</span>
      </label>
      {errore && <p role="alert" className="text-sm" style={{ color: "var(--red)" }}>{errore}</p>}
      <div>
        <button type="submit" className="btn btn-navy" disabled={stato === "sending" || !consenso}>
          {stato === "sending" && <Loader2 className="h-4 w-4 animate-spin" />} Invia la richiesta
        </button>
      </div>
      <p style={{ fontSize: 12.5, color: "var(--muted-mk)" }}>
        Titolare dei dati è PrevAI. Dettagli nella <Link href={PATHS.PRIVACY}>privacy policy</Link>.
      </p>
    </form>
  );
}
