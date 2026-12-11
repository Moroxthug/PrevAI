// FUNNEL-4/7 (righe 85, 88): la pagina per le imprese sulle richieste dei
// clienti (FUNNEL-7: la prima che la prende la riceve, da sola). Resa al build (entry-server.tsx) e idratata; noindex
// e fuori dalla sitemap finché il servizio non apre (D27). I conteggi per
// provincia arrivano dall'API solo quando il titolare li accende (D29): prima
// la sezione dice onestamente che non ci sono ancora numeri da mostrare.
import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import {
  ArrowRight, BadgeEuro, BellRing, Clock3, Crown, Eye, Hand, Inbox, MapPin, ShieldCheck,
} from "lucide-react";
import { PREZZI_PIANI, RICHIESTE_CONSERVAZIONE_GIORNI, RICHIESTE_LAVORI, RICHIESTE_PRIORITA_ORE, provinceName, type CellaConteggio } from "@workspace/config";
import { SeoHead } from "@/components/seo-head";
import { FaqList } from "@/components/faq-list";
import { useAuth } from "@/hooks/use-auth";
import { useNoIndex } from "@/hooks/use-no-index";
import { RICHIESTE_CLIENTI_ATTIVE } from "@/data/funnel";
import {
  FAQ_LANDING_RICHIESTE, LANDING_RICHIESTE_PATH, LANDING_RICHIESTE_SEO, PIANI_RICHIESTE, PREZZO_RICHIESTA, landingRichiesteIndicizzabile,
} from "@/data/richieste-landing";

const API_CONTEGGI = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/public/richieste/conteggi`;
const etichetta = (slug: string) => RICHIESTE_LAVORI.find((l) => l.slug === slug)?.label ?? slug;

const PASSI = [
  { titolo: "Scegli mestieri e zona", testo: "In Impostazioni → Richieste dei clienti: i lavori che fai e fino a 10 province. Un interruttore e sei dentro." },
  { titolo: "Il cliente descrive il lavoro", testo: "Su PrevAI, gratis: cosa c'è da fare, dove e quando. Dà il consenso a essere contattato dalle imprese della zona." },
  { titolo: "Chi la prende per primo, la ha", testo: "Ti avvisiamo con email e notifica. Prendila e il cliente entra nei tuoi Contatti con email e telefono: solo nei tuoi." },
];

const REGOLE = [
  { icon: Hand, tono: "g", titolo: "Una richiesta, una impresa", testo: "La prima che la prende riceve i contatti. Il cliente non viene chiamato da dieci imprese." },
  { icon: Crown, tono: "t", titolo: `Su misura: ${RICHIESTE_PRIORITA_ORE} ore prima`, testo: `Le richieste nuove le vedono prima le imprese ${PREZZI_PIANI.monthly_elite.nome}. Poi si aprono a tutti.` },
  { icon: BadgeEuro, tono: "p", titolo: `${PREZZO_RICHIESTA} solo se la prendi`, testo: `Vederle è gratis. Con ${PREZZI_PIANI.monthly_pro.nome} e ${PREZZI_PIANI.monthly_elite.nome} sono incluse.` },
  { icon: ShieldCheck, tono: "g", titolo: "Solo con il consenso", testo: "Il cliente accetta di essere contattato per quel lavoro, con un testo che registriamo." },
  { icon: Eye, tono: "t", titolo: "Il cliente sa chi sei", testo: "Quando la prendi, gli scriviamo nome e contatti della tua impresa." },
  { icon: Clock3, tono: "p", titolo: `Via dopo ${RICHIESTE_CONSERVAZIONE_GIORNI} giorni`, testo: "La richiesta si cancella da sola, o prima con un clic del cliente." },
];

type Conteggi = { pubblici: boolean; minimo: number; celle: CellaConteggio[] };

export default function RichiesteClientiLandingPage() {
  const { isSignedIn } = useAuth();
  useNoIndex(!landingRichiesteIndicizzabile());
  const cta = isSignedIn ? "/dashboard/settings/richieste" : "/sign-up/";
  const ctaTesto = isSignedIn ? "Imposta mestieri e zona" : "Prova PrevAI gratis";

  return (
    <div className="flex flex-col min-h-screen bg-white rc-page">
      <SeoHead title={LANDING_RICHIESTE_SEO.title} description={LANDING_RICHIESTE_SEO.description} canonical={`https://prevai.it${LANDING_RICHIESTE_PATH}`} />

      {/* ── HERO ─────────────────────────────────────────────── */}
      <section className="hero on-dark rc-hero">
        <div className="wrap hero-grid">
          <div>
            <p className="eyebrow on-dark rc-eyebrow">
              Per le imprese
              {!RICHIESTE_CLIENTI_ATTIVE && <span className="chip chip-yellow">In arrivo</span>}
            </p>
            <h1 style={{ marginTop: 18 }}>
              Clienti della tua zona.{" "}
              <span className="rc-accent">Uno a te, non a dieci.</span>
            </h1>
            <p className="lead">
              Chi cerca un'impresa su PrevAI descrive il lavoro e la provincia. Le imprese della zona lo vedono: la prima che prende la richiesta riceve i contatti del cliente, e per le altre si chiude.
            </p>
            <div className="hero-cta">
              <Link href={cta} className="btn btn-white">{ctaTesto}</Link>
              <a href="#come-funziona" className="btn btn-outline-light">Come funziona</a>
            </div>
            <p className="hero-note">
              {RICHIESTE_CLIENTI_ATTIVE
                ? `${PREZZO_RICHIESTA} a richiesta presa · Incluse con ${PREZZI_PIANI.monthly_pro.nome} e ${PREZZI_PIANI.monthly_elite.nome} · Un cliente, una impresa`
                : "Il servizio apre a breve: puoi già scegliere mestieri e zona, e ti avvisiamo dalla prima richiesta."}
            </p>
          </div>
          <RichiestaMock />
        </div>
      </section>

      {/* ── COME FUNZIONA ────────────────────────────────────── */}
      <section className="sec" id="come-funziona" style={{ scrollMarginTop: 80 }}>
        <div className="wrap">
          <div className="sec-head">
            <div>
              <span className="eyebrow grey">Come funziona</span>
              <h2 className="h2">Tu scegli il lavoro che vuoi. Il cliente arriva già con le idee chiare.</h2>
            </div>
          </div>
          <div className="steps3" style={{ marginTop: 0 }}>
            {PASSI.map((p, i) => (
              <div key={p.titolo} className="step">
                <span className="n">{i + 1}</span>
                <b>{p.titolo}</b>
                <p>{p.testo}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── LE REGOLE ────────────────────────────────────────── */}
      <section className="sec soft">
        <div className="wrap">
          <div className="sec-head">
            <div>
              <span className="eyebrow grey">Le regole</span>
              <h2 className="h2">Una richiesta, una impresa: chi arriva prima</h2>
              <p className="sec-sub">Le stesse regole per tutti, scritte qui.</p>
            </div>
          </div>
          <div className="rc-rules">
            {REGOLE.map((r) => (
              <div key={r.titolo} className="dd-feat">
                <span className={`fi ${r.tono}`}><r.icon className="h-5 w-5" aria-hidden="true" /></span>
                <div>
                  <b>{r.titolo}</b>
                  <p>{r.testo}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── DOVE CHIEDONO ────────────────────────────────────── */}
      <ConteggiSection />

      {/* ── PIANI ────────────────────────────────────────────── */}
      <section className="sec impact on-dark">
        <div className="wrap">
          <div style={{ maxWidth: 720 }}>
            <span className="eyebrow on-dark">Quanto costa</span>
            <h2 className="h2" style={{ margin: "14px 0" }}>Vederle è gratis. Paghi solo quelle che prendi.</h2>
            <p className="lead">Niente crediti da ricaricare e niente abbonamento obbligatorio. Se paghi e un'altra impresa l'ha presa un attimo prima, ti rimborsiamo subito.</p>
          </div>
          <div className="stat-grid rc-plans">
            {PIANI_RICHIESTE.map((p) => (
              <div key={p.testo} className="stat">
                <b>{p.titolo}{p.per && <em className="rc-per">{p.per}</em>}</b>
                <span>{p.testo}</span>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 36 }}>
            <a href="/#plans" className="cta-link rc-link-dark">Confronta i piani <ArrowRight className="chev" aria-hidden="true" /></a>
          </div>
        </div>
      </section>

      {/* ── DOMANDE ──────────────────────────────────────────── */}
      <section className="sec" id="domande">
        <div className="wrap" style={{ maxWidth: 820 }}>
          <span className="eyebrow grey">Domande frequenti</span>
          <h2 className="h2" style={{ margin: "14px 0 28px" }}>Prima di accendere l'interruttore</h2>
          <FaqList items={FAQ_LANDING_RICHIESTE.map((f) => ({ q: f.domanda, a: f.risposta }))} />
        </div>
      </section>

      {/* ── CTA ──────────────────────────────────────────────── */}
      <section className="cta on-dark rc-cta">
        <div className="wrap cta-in">
          <span className="eyebrow on-dark">Richieste dei clienti</span>
          <h2>Il prossimo cliente della tua zona può cercare te.</h2>
          <p>Scegli mestieri e province in un minuto. Al resto pensano le regole.</p>
          <div className="cta-actions">
            <Link href={cta} className="btn btn-white">{ctaTesto}</Link>
            <a href="/richiedi-preventivo/" className="btn btn-outline-light">Guarda cosa vede il cliente</a>
          </div>
          <p className="cta-fine">Prova gratuita di 7 giorni · Nessuna carta di credito · {PREZZO_RICHIESTA} solo per le richieste che prendi</p>
        </div>
      </section>
    </div>
  );
}

/** L'esempio a destra nell'eroe: come arriva una richiesta nei Contatti. Marcato come esempio. */
function RichiestaMock() {
  return (
    <div className="rc-mock" aria-label="Esempio di richiesta da prendere">
      <div className="rc-toast" aria-hidden="true">
        <span className="rc-toast-ic"><BellRing className="h-4 w-4" /></span>
        <span>
          <b>Nuova richiesta nella tua zona</b>
          <small>Tinteggiatura e pittura · Bari</small>
        </span>
      </div>
      <div className="doc-mock">
        <div className="dm-bar">
          <Inbox className="h-4 w-4" style={{ color: "var(--navy)" }} aria-hidden="true" />
          <b>Richieste · Da prendere</b>
          <span className="chip chip-grey">Esempio</span>
        </div>
        <div className="dm-body">
          <div className="dm-co">
            <div>
              <b>Tinteggiatura e pittura</b>
              Nome e contatti dopo averla presa
            </div>
            <div style={{ textAlign: "right" }}>
              <b><MapPin className="inline h-3.5 w-3.5" aria-hidden="true" /> Bari</b>
              CAP 70121
            </div>
          </div>
          <div className="dm-row"><span>Quando</span><span className="v">Entro 1–3 mesi</span></div>
          <div className="dm-row"><span>Chi la prende</span><span className="v">La prima impresa</span></div>
          <p className="rc-quote">“Tre camere, soggiorno e corridoio, circa 80 mq. Pareti in buono stato, una con un po' di muffa.”</p>
        </div>
        <div className="dm-chips">
          <span className="chip chip-green">Consenso registrato</span>
          <span className="chip chip-teal">Prendo io</span>
          <span className="chip chip-purple">Preventivo in 30 secondi</span>
        </div>
      </div>
    </div>
  );
}

function ConteggiSection() {
  const [dati, setDati] = useState<Conteggi | null>(null);
  const [lavoro, setLavoro] = useState("");
  useEffect(() => {
    fetch(API_CONTEGGI, { cache: "no-cache" })
      .then((r) => (r.ok ? (r.json() as Promise<Conteggi>) : null))
      .then(setDati)
      .catch(() => setDati(null));
  }, []);

  const perProvincia = useMemo(() => {
    const celle = (dati?.celle ?? []).filter((c) => !lavoro || c.lavoro === lavoro);
    const mappa = new Map<string, { totale: number; celle: CellaConteggio[] }>();
    for (const c of celle) {
      const p = mappa.get(c.provincia) ?? { totale: 0, celle: [] };
      p.totale += c.richieste;
      p.celle.push(c);
      mappa.set(c.provincia, p);
    }
    return [...mappa.entries()].sort((a, b) => b[1].totale - a[1].totale).slice(0, 12);
  }, [dati, lavoro]);
  const massimo = Math.max(1, ...perProvincia.flatMap(([, p]) => p.celle.map((c) => c.richieste)));
  const mostra = dati?.pubblici && (dati.celle.length ?? 0) > 0;
  const lavoriPresenti = useMemo(() => [...new Set((dati?.celle ?? []).map((c) => c.lavoro))], [dati]);

  return (
    <section className="sec" id="dove">
      <div className="wrap">
        <div className="sec-head">
          <div>
            <span className="eyebrow grey">Dove chiedono i clienti</span>
            <h2 className="h2">Richieste degli ultimi 90 giorni, per provincia</h2>
          </div>
          {mostra && lavoriPresenti.length > 1 && (
            <select aria-label="Filtra per mestiere" className="rc-select" value={lavoro} onChange={(e) => setLavoro(e.target.value)}>
              <option value="">Tutti i mestieri</option>
              {lavoriPresenti.map((l) => <option key={l} value={l}>{etichetta(l)}</option>)}
            </select>
          )}
        </div>

        {mostra ? (
          <>
            <div className="rc-prov-grid">
              {perProvincia.map(([sigla, p]) => (
                <div key={sigla} className="card rc-prov">
                  <div className="rc-prov-head">
                    <b>{provinceName(sigla)}</b>
                    <span className="rc-prov-tot">{p.totale}<small> richieste</small></span>
                  </div>
                  {p.celle.slice(0, 4).map((c) => (
                    <div key={c.lavoro} className="rc-bar-row">
                      <div className="hbar-top"><span>{etichetta(c.lavoro)}</span><span>{c.richieste}</span></div>
                      <div className="hbar"><div style={{ width: `${(c.richieste / massimo) * 100}%`, height: "100%", background: "var(--green)", borderRadius: 99 }} /></div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <p className="rc-fine">Contiamo solo province e mestieri con almeno {dati!.minimo} richieste, così nessun numero piccolo dice chi ha chiesto. Le richieste si cancellano dopo 90 giorni.</p>
          </>
        ) : (
          <div className="card rc-empty">
            <span className="fi g rc-empty-ic"><MapPin className="h-6 w-6" aria-hidden="true" /></span>
            <div>
              <b>Qui vedrai quante richieste arrivano nella tua provincia</b>
              <p>
                Mostriamo solo numeri veri: una provincia compare quando un mestiere arriva ad almeno {dati?.minimo ?? 5} richieste. {RICHIESTE_CLIENTI_ATTIVE ? "Stiamo raccogliendo le prime." : "Il conteggio parte con il servizio."} Intanto puoi scegliere mestieri e zona, così ti avvisiamo dalla prima richiesta della tua provincia.
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
