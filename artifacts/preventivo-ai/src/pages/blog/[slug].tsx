import { useEffect, useState } from "react";
import { useParams, Link } from "wouter";
import { ArrowRight } from "lucide-react";
import type { BlogArticle } from "@/data/blog-data";
import type { RisorsaArticolo } from "@/data/risorse-articolo";
import { pubblicoArticolo, invitoClienti } from "@/data/funnel";
import { SECTORS, ACTIVE_CITIES, CITY_SECTORS } from "@/data/seo-data";
import { extractToc, injectHeadingIds } from "@/data/blog-toc";
import { SeoHead } from "@/components/seo-head";
import { useLanguage } from "@/i18n/LanguageContext";

function formatDate(iso: string, _lang?: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
}

const CATEGORY_CHIPS: Record<string, string> = {
  Trades: "chip-grey",
  Pricing: "chip-teal",
  Advice: "chip-yellow",
  Tools: "chip-green",
  Innovation: "chip-purple",
  Business: "chip-red",
};

const BASE_URL = "https://prevai.it";

// Le pagine articolo arrivano prerenderizzate e statiche (main.tsx non monta
// l'App su /blog/…): questa pagina serve solo quando si naviga verso un
// articolo dall'interno dell'app. I corpi di tutti gli articoli pesano decine
// di kB gzip, quindi si caricano dopo il primo disegno invece di stare nel
// chunk della pagina (bundle budget, PERF-1).
export default function BlogArticlePage() {
  const [dati, setDati] = useState<{ articles: BlogArticle[]; risorse: RisorseFn } | null>(null);
  useEffect(() => {
    let vivo = true;
    void Promise.all([import("@/data/blog-data"), import("@/data/risorse-articolo")]).then(([b, r]) => {
      if (vivo) setDati({ articles: b.BLOG_ARTICLES, risorse: r.risorsePerArticolo });
    });
    return () => { vivo = false; };
  }, []);
  if (!dati) return <div style={{ minHeight: "60vh" }} />;
  return <BlogArticleView articles={dati.articles} risorsePer={dati.risorse} />;
}

type RisorseFn = (slug: string, relatedSectors: readonly string[]) => RisorsaArticolo[];

function BlogArticleView({ articles, risorsePer }: { articles: BlogArticle[]; risorsePer: RisorseFn }) {
  const { t, lang } = useLanguage();
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const article = articles.find((a) => a.slug === slug);

  if (!article) {
    return (
      <div className="wrap" style={{ textAlign: "center", paddingBlock: "clamp(80px, 10vw, 140px)" }}>
        <h1 className="h2">{t("blog.articleNotFoundTitle")}</h1>
        <p className="lead" style={{ margin: "16px auto 32px" }}>{t("blog.articleNotFoundBody")}</p>
        <Link href="/blog/" className="btn btn-navy">
          {t("blog.backToBlog")}
        </Link>
      </div>
    );
  }

  const canonical = `${BASE_URL}/blog/${article.slug}/`;
  const toc = extractToc(article.contentHtml);
  const bodyHtml = injectHeadingIds(article.contentHtml);

  const relatedArticles = articles.filter(
    (a) => a.slug !== article.slug &&
      (a.relatedSectors.some((s) => article.relatedSectors.includes(s)) ||
        a.category === article.category)
  ).slice(0, 3);

  const risorse = risorsePer(article.slug, article.relatedSectors);

  const relatedSectorObjects = article.relatedSectors
    .map((s) => SECTORS[s])
    .filter(Boolean);

  const geoSectorSlug = article.relatedSectors.find((s) => CITY_SECTORS.includes(s));
  const geoSector = geoSectorSlug ? SECTORS[geoSectorSlug] : undefined;
  // FUNNEL-1: invito per i clienti finali sugli articoli "quanto costa"
  const invito = pubblicoArticolo(article.slug, article.category) === "clienti" ? invitoClienti(article.slug, geoSectorSlug) : null;

  const jsonLd = [
    {
      "@context": "https://schema.org" as const,
      "@type": "Article" as const,
      headline: article.title,
      description: article.metaDescription,
      url: canonical,
      datePublished: article.publishedAt,
      dateModified: article.updatedAt ?? article.publishedAt,
      inLanguage: "en",
      author: { "@type": "Organization" as const, name: "prevai", url: BASE_URL },
      publisher: {
        "@type": "Organization" as const,
        name: "prevai",
        url: BASE_URL,
        logo: { "@type": "ImageObject" as const, url: `${BASE_URL}/icon-192.png`, width: 192, height: 192 },
      },
    },
    {
      "@context": "https://schema.org" as const,
      "@type": "BreadcrumbList" as const,
      itemListElement: [
        { "@type": "ListItem" as const, position: 1, name: "Home", item: BASE_URL },
        { "@type": "ListItem" as const, position: 2, name: "Blog", item: `${BASE_URL}/blog` },
        { "@type": "ListItem" as const, position: 3, name: article.title, item: canonical },
      ],
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <SeoHead
        title={`${article.seoTitle ?? article.title} | prevai`}
        description={article.metaDescription}
        canonical={canonical}
        ogType="article"
        jsonLd={jsonLd}
      />

      <div className="wrap">
        <nav aria-label={t("seo.city.breadcrumbAria")} className="crumbs">
          <Link href="/">{t("blog.breadcrumbHome")}</Link>
          <span className="crumb-sep" aria-hidden="true">/</span>
          <Link href="/blog/">{t("blog.breadcrumbBlog")}</Link>
          <span className="crumb-sep" aria-hidden="true">/</span>
          <span className="crumb-current" style={{ maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} aria-current="page">{article.title}</span>
        </nav>
      </div>

      <article className="flex-1">
        <header className="wrap" style={{ maxWidth: 780, paddingBlock: "clamp(12px, 2vw, 24px) clamp(32px, 4vw, 48px)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", marginBottom: 20 }}>
            <span className={`chip ${CATEGORY_CHIPS[article.category] ?? "chip-grey"}`}>{article.category}</span>
            <span style={{ fontSize: 13, color: "var(--faint)" }}>{article.readingTimeMin} {t("blog.readingTimeSuffix")}</span>
            <time style={{ fontSize: 13, color: "var(--faint)" }} dateTime={article.publishedAt}>
              {formatDate(article.publishedAt, lang)}
            </time>
          </div>
          <h1 style={{ fontSize: "clamp(1.9rem, 3.4vw, 2.7rem)", fontWeight: 800, letterSpacing: "-.02em", color: "var(--navy)", lineHeight: 1.15, marginBottom: 16 }}>
            {article.title}
          </h1>
          <p className="lead" style={{ maxWidth: "none" }}>
            {article.metaDescription}
          </p>
        </header>

        <div className="wrap" style={{ maxWidth: 780, paddingBottom: "clamp(40px, 5vw, 64px)" }}>
          {toc.length >= 2 && (
            <nav aria-label={t("blog.toc")} className="blog-toc">
              <p className="label">{t("blog.toc")}</p>
              <ol>
                {toc.map((item) => (
                  <li key={item.id} className={item.level === 3 ? "sub" : ""}>
                    <a href={`#${item.id}`}>{item.text}</a>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          <div
            className="prose blog-prose max-w-none"
            dangerouslySetInnerHTML={{ __html: bodyHtml }}
          />
        </div>

        {risorse.length > 0 && (
          <section className="sec" style={{ paddingBlock: "clamp(36px, 4vw, 56px)" }}>
            <div className="wrap" style={{ maxWidth: 780 }}>
              <h2 className="eyebrow grey" style={{ marginBottom: 18 }}>Strumenti gratuiti per questo lavoro</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {risorse.map((r) => (
                  <a key={r.href + r.titolo} href={r.href} className="card" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 4 }}>
                    <span style={{ fontSize: 12.5, color: "var(--muted-mk)" }}>{r.tipo}</span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "var(--navy)", lineHeight: 1.4 }}>{r.titolo}</span>
                  </a>
                ))}
              </div>
            </div>
          </section>
        )}

        {relatedSectorObjects.length > 0 && (
          <section className="sec soft" style={{ paddingBlock: "clamp(36px, 4vw, 56px)" }}>
            <div className="wrap" style={{ maxWidth: 780 }}>
              <h2 className="eyebrow grey" style={{ marginBottom: 18 }}>{t("blog.quotesBySector")}</h2>
              <div className="blog-links">
                {relatedSectorObjects.map((sector) => (
                  <Link key={sector.slug} href={`/preventivi/${sector.slug}/`} className="blog-link-pill">
                    <ArrowRight className="h-3.5 w-3.5" />
                    {t("blog.quotesForPrefix")} {sector.label}
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        {geoSector && (
          <section className="sec" style={{ paddingBlock: "clamp(36px, 4vw, 56px)" }}>
            <div className="wrap" style={{ maxWidth: 780 }}>
              <h2 className="eyebrow grey" style={{ marginBottom: 18 }}>
                {t("blog.quotesInYourCityPrefix")} {geoSector.labelPlural} {t("blog.quotesInYourCitySuffix")}
              </h2>
              <div className="blog-links">
                {ACTIVE_CITIES.map((city) => (
                  <Link key={city.slug} href={`/preventivi/${geoSector.slug}/${city.slug}/`} className="blog-link-pill">
                    <ArrowRight className="h-3.5 w-3.5" />
                    {city.name}
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        {relatedArticles.length > 0 && (
          <section className="sec soft" style={{ paddingBlock: "clamp(40px, 5vw, 64px)" }}>
            <div className="wrap" style={{ maxWidth: 780 }}>
              <h2 className="h2" style={{ fontSize: "1.5rem", marginBottom: 24 }}>{t("blog.relatedArticles")}</h2>
              <div className="grid sm:grid-cols-3 gap-5">
                {relatedArticles.map((a) => (
                  <Link key={a.slug} href={`/blog/${a.slug}/`} className="card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 10 }}>
                    <span className={`chip ${CATEGORY_CHIPS[a.category] ?? "chip-grey"}`} style={{ alignSelf: "flex-start" }}>
                      {a.category}
                    </span>
                    <span style={{ fontSize: 13.5, fontWeight: 700, color: "var(--navy)", lineHeight: 1.4 }}>
                      {a.title}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}
      </article>

      <section className="cta on-dark" id="trial">
        <div className="cta-bg">
          <img src="https://picsum.photos/seed/prevai-blog-article-cta/1800/900" alt="" aria-hidden="true" loading="lazy" />
        </div>
        <div className="wrap cta-in">
          {invito ? (
            <>
              <h2>{invito.titolo}</h2>
              <p>{invito.testo}</p>
              <div className="cta-actions">
                <Link href={invito.primario.href} className="btn btn-white">
                  {invito.primario.label}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href={invito.imprese.href} className="btn btn-outline-light">
                  {invito.imprese.label}
                </Link>
              </div>
            </>
          ) : (
            <>
              <h2>
                {t("blog.ctaTitlePrefix")} <span style={{ color: "#8ef07f" }}>{t("blog.ctaTitleHighlight")}</span>
              </h2>
              <p>{t("blog.ctaBody")}</p>
              <div className="cta-actions">
                <Link href="/sign-up/" className="btn btn-white">
                  {t("blog.ctaButton")}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
