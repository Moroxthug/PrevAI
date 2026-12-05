// STRUMENTI-1: la pagina di un calcolatore gratuito. Prerenderizzata
// (entry-server SSR_PAGES) e idratata come le pagine del centro assistenza:
// title e description qui devono restare quelli di scripts/prerender-seo.ts.
import { useParams, Link } from "wouter";
import { ArrowRight, Calculator } from "lucide-react";
import { SeoHead } from "@/components/seo-head";
import { CALCOLATORI } from "@/components/strumenti/calcolatori";
import { STRUMENTI, trovaStrumento } from "@/data/strumenti";

const BASE_URL = "https://prevai.it";

export default function StrumentoPage() {
  const params = useParams<{ slug: string }>();
  const s = trovaStrumento(params.slug);

  if (!s) {
    return (
      <div className="wrap" style={{ textAlign: "center", paddingBlock: "clamp(80px, 10vw, 140px)" }}>
        <h1 className="h2">Strumento non trovato</h1>
        <p className="lead" style={{ margin: "16px auto 32px" }}>L'indirizzo non corrisponde a nessun calcolatore.</p>
        <Link href="/strumenti/" className="btn btn-navy">Tutti gli strumenti</Link>
      </div>
    );
  }

  const Calcolatore = CALCOLATORI[s.slug];
  const canonical = `${BASE_URL}/strumenti/${s.slug}/`;
  const guide = s.guide;
  const altri = STRUMENTI.filter((x) => x.slug !== s.slug);

  const jsonLd = [
    {
      "@context": "https://schema.org" as const,
      "@type": "WebApplication" as const,
      name: s.h1,
      description: s.metaDescription,
      url: canonical,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any",
      inLanguage: "it",
      isAccessibleForFree: true,
      offers: { "@type": "Offer" as const, price: "0", priceCurrency: "EUR" },
      publisher: { "@type": "Organization" as const, name: "prevai", url: BASE_URL },
    },
    {
      "@context": "https://schema.org" as const,
      "@type": "FAQPage" as const,
      mainEntity: s.faq.map((f) => ({ "@type": "Question" as const, name: f.domanda, acceptedAnswer: { "@type": "Answer" as const, text: f.risposta } })),
    },
    {
      "@context": "https://schema.org" as const,
      "@type": "BreadcrumbList" as const,
      itemListElement: [
        { "@type": "ListItem" as const, position: 1, name: "Home", item: BASE_URL },
        { "@type": "ListItem" as const, position: 2, name: "Strumenti", item: `${BASE_URL}/strumenti/` },
        { "@type": "ListItem" as const, position: 3, name: s.nome, item: canonical },
      ],
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <SeoHead title={`${s.seoTitle} | prevai`} description={s.metaDescription} canonical={canonical} jsonLd={jsonLd} />

      <div className="wrap">
        <nav aria-label="Percorso" className="crumbs">
          <Link href="/">Home</Link>
          <span className="crumb-sep" aria-hidden="true">/</span>
          <Link href="/strumenti/">Strumenti</Link>
          <span className="crumb-sep" aria-hidden="true">/</span>
          <span className="crumb-current" aria-current="page">{s.nome}</span>
        </nav>
      </div>

      <header className="wrap" style={{ maxWidth: 980, paddingBlock: "clamp(12px, 2vw, 24px) clamp(20px, 3vw, 32px)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
          <span className="chip chip-teal"><Calculator className="h-3.5 w-3.5" aria-hidden="true" style={{ marginRight: 6 }} />Calcolatore gratuito</span>
        </div>
        <h1 style={{ fontSize: "clamp(1.8rem, 3.2vw, 2.5rem)", fontWeight: 800, letterSpacing: "-.02em", color: "var(--navy)", lineHeight: 1.15, marginBottom: 14 }}>
          {s.h1}
        </h1>
        <p className="lead" style={{ maxWidth: 760 }}>{s.intro}</p>
      </header>

      <main className="flex-1">
        <div className="wrap" style={{ maxWidth: 980, paddingBottom: "clamp(32px, 4vw, 48px)" }}>
          <div className="card calc-card">
            <Calcolatore />
          </div>
          <p className="calc-hint" style={{ marginTop: 12 }}>
            I calcoli avvengono nel tuo browser: nessun dato viene inviato. Risultati indicativi, da verificare sul cantiere e sulle schede tecniche dei prodotti.
          </p>
        </div>

        <section className="sec soft" style={{ paddingBlock: "clamp(36px, 4vw, 56px)" }}>
          <div className="wrap prose blog-prose" style={{ maxWidth: 780 }}>
            <h2>Come si calcola</h2>
            <ul>
              {s.formule.map((f) => <li key={f}>{f}</li>)}
            </ul>
            <h2>Domande frequenti</h2>
            {s.faq.map((f) => (
              <div key={f.domanda}>
                <h3>{f.domanda}</h3>
                <p>{f.risposta}</p>
              </div>
            ))}
          </div>
        </section>

        {guide.length > 0 && (
          <section className="sec" style={{ paddingBlock: "clamp(36px, 4vw, 56px)" }}>
            <div className="wrap" style={{ maxWidth: 780 }}>
              <h2 className="eyebrow grey" style={{ marginBottom: 18 }}>Le guide collegate</h2>
              <div className="blog-links">
                {guide.map((a) => (
                  <Link key={a.slug} href={`/blog/${a.slug}/`} className="blog-link-pill">
                    <ArrowRight className="h-3.5 w-3.5" />
                    {a.titolo}
                  </Link>
                ))}
              </div>
              <h2 className="eyebrow grey" style={{ margin: "32px 0 18px" }}>Altri strumenti</h2>
              <div className="blog-links">
                {altri.map((x) => (
                  <Link key={x.slug} href={`/strumenti/${x.slug}/`} className="blog-link-pill">
                    <Calculator className="h-3.5 w-3.5" />
                    {x.nome}
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      <section className="cta on-dark">
        <div className="cta-bg">
          <img src="https://picsum.photos/seed/prevai-blog-article-cta/1800/900" alt="" aria-hidden="true" loading="lazy" />
        </div>
        <div className="wrap cta-in">
          <h2>
            Dal calcolo al preventivo <span style={{ color: "#8ef07f" }}>in pochi minuti</span>
          </h2>
          <p>Descrivi il lavoro a PrevAI: voci, quantità, IVA e totale in un PDF pronto da inviare. Ci sono anche il generatore per {s.settore.nome} e la prova gratuita.</p>
          <div className="cta-actions">
            <Link href="/sign-up/" className="btn btn-white">
              Prova PrevAI gratis
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href={`/preventivi/${s.settore.slug}/`} className="cta-link light">
              Preventivi per {s.settore.nome} <ArrowRight className="chev h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
