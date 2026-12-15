import { writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

import { SECTORS, CITIES, ACTIVE_CITIES, CITY_SECTORS } from "../src/data/seo-data.js";
import { BLOG_ARTICLES, BLOG_CATEGORIES } from "../src/data/blog-data.js";
import { PUBLIC_ROUTES } from "../src/data/sitemap-routes.js";
import { HELP_ARTICLES } from "../src/data/help-articles.js";
import { PAGINE_PREZZI, PREZZI_AGGIORNATI, REGIONI_PREZZI } from "../src/data/prezzari/pagine.js";
import { STRUMENTI } from "../src/data/strumenti.js";

const BASE_URL = "https://prevai.it";

// The half-dozen highest-population metros get a slightly higher priority
// than the rest of ACTIVE_CITIES.
const TIER1_CITY_SLUGS = new Set([
  "roma", "milano", "napoli", "torino", "palermo", "genova", "bologna",
  "firenze", "bari", "catania", "venezia", "verona", "messina", "padova",
  "trieste", "brescia", "reggio-calabria", "modena", "parma", "prato",
]);

function url(loc: string, priority: string, changefreq: string, lastmod: string): string {
  return `  <url>
    <loc>${loc}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;
}

const entries: string[] = [];

// Static public routes — add trailing slash to all paths except root "/".
// Every lastmod below is a fixed date so the committed sitemap.xml only
// changes when content does (no build-date churn).
for (const route of PUBLIC_ROUTES) {
  const loc = route.path === "/" ? `${BASE_URL}/` : `${BASE_URL}${route.path}/`;
  entries.push(url(loc, route.priority, route.changefreq, route.lastmod));
}
// SEO sector landing pages (V2-2: solo italiano; slug v1 in V2-2b)
// Landing riscritte dopo il 1/5: la loro data vera, così Google le ripassa.
const SECTOR_LASTMOD: Record<string, string> = {
  "modello-word": "2026-10-21",
  condizionatori: "2026-10-21",
};
for (const sectorSlug of Object.keys(SECTORS)) {
  entries.push(url(`${BASE_URL}/preventivi/${sectorSlug}/`, "0.8", "monthly", SECTOR_LASTMOD[sectorSlug] ?? "2026-05-01"));
}

// SEO city×sector pages — restricted to ACTIVE_CITIES (see seo-data.ts) to
// concentrate crawl budget instead of spreading it across 1000+ URLs.
for (const sectorSlug of CITY_SECTORS) {
  for (const city of ACTIVE_CITIES) {
    const priority = TIER1_CITY_SLUGS.has(city.slug) ? "0.7" : "0.6";
    entries.push(url(`${BASE_URL}/preventivi/${sectorSlug}/${city.slug}/`, priority, "monthly", "2026-10-23")); // riscritte da data/citta/ il 23/10
  }
}

// Help centre (Phase 70) — lastmod is each article's updatedAt; POCKET-7 adds the video page
entries.push(url(`${BASE_URL}/help/video/`, "0.6", "monthly", "2026-10-23"));
for (const article of HELP_ARTICLES) {
  entries.push(url(`${BASE_URL}/help/${article.slug}/`, "0.7", "monthly", article.updatedAt));
}

// STRUMENTI-1: i calcolatori gratuiti (l'indice è in PUBLIC_ROUTES)
for (const s of STRUMENTI) {
  entries.push(url(`${BASE_URL}/strumenti/${s.slug}/`, "0.8", "monthly", s.updatedAt));
}

// PREZZARIO-2: i prezzi ufficiali per lavoro e per regione
for (const path of [...PAGINE_PREZZI.map((p) => p.slug), ...REGIONI_PREZZI.map((r) => `regione/${r}`)]) {
  entries.push(url(`${BASE_URL}/prezzi/${path}/`, "0.8", "monthly", PREZZI_AGGIORNATI));
}

// Blog — categories get a stable aggregate date; articles use updatedAt when rewritten, else publishedAt
for (const cat of BLOG_CATEGORIES) {
  entries.push(url(`${BASE_URL}/blog/categoria/${cat.slug}/`, "0.7", "weekly", "2026-05-01"));
}
for (const article of BLOG_ARTICLES) {
  entries.push(url(`${BASE_URL}/blog/${article.slug}/`, "0.7", "monthly", article.updatedAt ?? article.publishedAt));
}

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</urlset>
`;

const outPath = join(__dirname, "../public/sitemap.xml");
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, sitemap, "utf-8");
console.log(`Sitemap written: ${outPath} (${entries.length} URLs)`);

// ─── robots.txt ──────────────────────────────────────────────────────────────
// Disallow crawling of city pages outside ACTIVE_CITIES so Googlebot doesn't
// keep spending crawl budget on the ~960 pages we no longer prerender or list
// in the sitemap (they still resolve to the generic SPA shell if visited
// directly, but carry no unique SEO content worth indexing right now).
const activeSlugSet = new Set(ACTIVE_CITIES.map((c) => c.slug));
const inactiveCitySlugs = CITIES.map((c) => c.slug).filter((slug) => !activeSlugSet.has(slug));

const robotsTxt = `User-agent: *
Allow: /

Disallow: /dashboard
Disallow: /dashboard/
Disallow: /sign-in
Disallow: /sign-up
Disallow: /reset-password
Disallow: /onboarding
Disallow: /admin
Disallow: /api
Disallow: /p/
Disallow: /i/
Disallow: /sign/
Disallow: /t/
Disallow: /team-invite/
Disallow: /entra
Disallow: /commercialista/
Disallow: /portal/
Disallow: /studio

# City pages outside the active region (see ACTIVE_CITIES in seo-data.ts)
${inactiveCitySlugs.map((slug) => `Disallow: /preventivi/*/${slug}/`).join("\n")}

Sitemap: https://prevai.it/sitemap.xml
`;

const robotsOutPath = join(__dirname, "../public/robots.txt");
writeFileSync(robotsOutPath, robotsTxt, "utf-8");
console.log(`robots.txt written: ${robotsOutPath} (${inactiveCitySlugs.length} city patterns disallowed)`);
