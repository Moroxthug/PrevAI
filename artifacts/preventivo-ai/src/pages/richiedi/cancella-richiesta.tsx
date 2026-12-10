// FUNNEL-2: il link "Cancella la mia richiesta" dell'email di conferma.
// Si cancella solo col clic (non all'apertura): i filtri antispam aprono i link.
import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { PublicLayout } from "@/components/layout/public-layout";
import { SeoHead } from "@/components/seo-head";

const API = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/public/richieste/cancella`;

export default function CancellaRichiestaPage() {
  const token = typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("t") ?? "";
  const [stato, setStato] = useState<"idle" | "sending" | "done" | "error">("idle");

  const cancella = async () => {
    setStato("sending");
    try {
      const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: token }) });
      setStato(r.ok ? "done" : "error");
    } catch {
      setStato("error");
    }
  };

  return (
    <PublicLayout>
      <SeoHead title="Cancella la richiesta di preventivo | PrevAI" description="Cancella la tua richiesta di preventivo." canonical="https://prevai.it/richiedi-preventivo/cancella/" noIndex />
      <section className="sec" style={{ paddingBlock: "clamp(48px, 7vw, 96px)" }}>
        <div className="wrap" style={{ maxWidth: 560 }}>
          <div className="card" style={{ padding: "clamp(20px, 3vw, 32px)", textAlign: "center" }}>
            {stato === "done" ? (
              <p role="status" style={{ display: "flex", gap: 8, justifyContent: "center", alignItems: "center", fontWeight: 700, color: "var(--navy)" }}>
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> Fatto: la richiesta non c'è più.
              </p>
            ) : (
              <>
                <h1 className="h2" style={{ fontSize: "clamp(1.4rem, 2.2vw, 1.8rem)", marginBottom: 10 }}>Cancellare la richiesta?</h1>
                <p style={{ fontSize: 15.5, color: "var(--muted-mk)", lineHeight: 1.6, marginBottom: 20 }}>
                  Togliamo dal nostro sistema la richiesta e i tuoi contatti. Le imprese che l'hanno già ricevuta possono averli conservati: se vuoi, chiedi anche a loro di cancellarli.
                </p>
                {!token || stato === "error" ? (
                  <p role="alert" style={{ color: "var(--red)", fontSize: 14 }}>
                    Il link non è valido. Scrivici a <a href="mailto:privacy@prevai.it">privacy@prevai.it</a> e la cancelliamo noi.
                  </p>
                ) : (
                  <button type="button" className="btn btn-navy" onClick={cancella} disabled={stato === "sending"}>
                    {stato === "sending" && <Loader2 className="h-4 w-4 animate-spin" />} Sì, cancellala
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
