// STRUMENTI-1: indice dei calcolatori gratuiti. Prerenderizzato e idratato
// come /help/; title e description sono STRUMENTI_INDEX_SEO, gli stessi del prerender.
import { Link } from "wouter";
import { ArrowRight, Calculator } from "lucide-react";
import { SeoHead } from "@/components/seo-head";
import { STRUMENTI, STRUMENTI_INDEX_SEO } from "@/data/strumenti";

const BASE_URL = "https://prevai.it";

export default function StrumentiIndexPage() {
  const canonical = `${BASE_URL}/strumenti/`;
  const jsonLd = [
    {
      "@context": "https://schema.org" as const,
      "@type": "CollectionPage" as const,
      name: "Strumenti gratuiti per preventivi",
      description: STRUMENTI_INDEX_SEO.description,
      url: canonical,
      inLanguage: "it",
      hasPart: STRUMENTI.map((s) => ({ "@type": "WebApplication" as const, name: s.h1, url: `${BASE_URL}/strumenti/${s.slug}/` })),
    },
    {
      "@context": "https://schema.org" as const,
      "@type": "BreadcrumbList" as const,
      itemListElement: [
        { "@type": "ListItem" as const, position: 1, name: "Home", item: BASE_URL },
        { "@type": "ListItem" as const, position: 2, name: "Strumenti", item: canonical },
      ],
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <SeoHead title={STRUMENTI_INDEX_SEO.title} description={STRUMENTI_INDEX_SEO.description} canonical={canonical} jsonLd={jsonLd} />

      <div className="wrap">
        <nav aria-label="Percorso" className="crumbs">
          <Link href="/">Home</Link>
          <span className="crumb-sep" aria-hidden="true">/</span>
          <span className="crumb-current" aria-current="page">Strumenti</span>
        </nav>
      </div>

      <header className="wrap" style={{ maxWidth: 780, paddingBlock: "clamp(12px, 2vw, 24px) clamp(28px, 3.5vw, 44px)" }}>
        <p className="eyebrow grey" style={{ marginBottom: 14 }}>Gratis, senza registrazione</p>
        <h1 style={{ fontSize: "clamp(1.9rem, 3.4vw, 2.6rem)", fontWeight: 800, letterSpacing: "-.02em", color: "var(--navy)", lineHeight: 1.15, marginBottom: 14 }}>
          Strumenti per fare i preventivi
        </h1>
        <p className="lead" style={{ maxWidth: "none" }}>
          Calcolatori per le quantità e i conti che entrano in ogni preventivo: metri quadri, materiali, IVA e prezzi. Funzionano nel browser, anche dal telefono in cantiere.
        </p>
      </header>

      <main className="flex-1 wrap" style={{ paddingBottom: "clamp(48px, 6vw, 80px)" }}>
        <div className="calc-index">
          {STRUMENTI.map((s) => (
            <Link key={s.slug} href={`/strumenti/${s.slug}/`} className="card calc-index-card">
              <span className="calc-index-icon" aria-hidden="true"><Calculator className="h-5 w-5" /></span>
              <span className="calc-index-title">{s.nome}</span>
              <span className="calc-index-text">{s.scheda}</span>
              <span className="cta-link" style={{ fontSize: 14, marginTop: "auto" }}>Apri il calcolatore <ArrowRight className="chev h-4 w-4" /></span>
            </Link>
          ))}
        </div>
        <p className="calc-hint" style={{ marginTop: 24 }}>
          Per i prezzi di riferimento ci sono i <Link href="/prezzi/">prezzi ufficiali dei lavori</Link> dei prezzari regionali. Cerchi i modelli? Ci sono il <Link href="/preventivi/modello-word/">modello di preventivo Word</Link>, il <Link href="/preventivi/modello-excel/">modello Excel</Link> e le <Link href="/blog/">guide del blog</Link>.
        </p>
      </main>
    </div>
  );
}
