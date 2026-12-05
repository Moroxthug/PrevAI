// Dicembre 2026 (STRUMENTI-1): articoli che accompagnano i calcolatori di
// /strumenti/ — prezzi di lavorazioni non ancora coperte e guide di gestione
// per chi fa preventivi. Solo i metadati: i corpi sono in ./blog-dicembre.ts.
import type { BlogArticleMeta } from "./blog-index";

export const BLOG_DICEMBRE_META: readonly BlogArticleMeta[] = [
  {
    slug: "quanto-costa-intonaco",
    title: "Quanto costa l'intonaco nel 2026: prezzi al mq per tipo, interni ed esterni",
    seoTitle: "Quanto costa l'intonaco al mq: prezzi 2026",
    metaDescription: "Prezzi dell'intonaco al mq nel 2026: premiscelato a macchina, civile tradizionale, deumidificante, termointonaco. Cosa è compreso, voci del preventivo ed esempio.",
    category: "Prezzi",
    publishedAt: "2026-12-04",
    readingTimeMin: 5,
    relatedSectors: ["muratore", "edilizia", "ristrutturazione"],
  },
  {
    slug: "quanto-costa-rasatura-pareti",
    title: "Quanto costa la rasatura delle pareti nel 2026: prezzi al mq e quando serve",
    seoTitle: "Quanto costa rasare le pareti al mq: prezzi 2026",
    metaDescription: "Costo della rasatura delle pareti al mq nel 2026: rasatura a una o due mani, su intonaco, cartongesso o piastrelle. Tempi, voci del preventivo e come calcolare i mq.",
    category: "Prezzi",
    publishedAt: "2026-12-04",
    readingTimeMin: 4,
    relatedSectors: ["imbianchino", "pittore", "muratore"],
  },
  {
    slug: "quanto-costa-riscaldamento-a-pavimento",
    title: "Quanto costa il riscaldamento a pavimento nel 2026: prezzi al mq e voci del preventivo",
    seoTitle: "Quanto costa il riscaldamento a pavimento al mq: 2026",
    metaDescription: "Costo del riscaldamento a pavimento nel 2026: impianto radiante al mq, massetto, collettori e generatore. Nuova costruzione o ristrutturazione, esempio per 90 mq.",
    category: "Prezzi",
    publishedAt: "2026-12-04",
    readingTimeMin: 6,
    relatedSectors: ["idraulico", "termoidraulico", "edilizia"],
  },
  {
    slug: "bonifico-parlante-ritenuta-artigiani",
    title: "Bonifico parlante e ritenuta dell'11%: cosa deve sapere l'artigiano",
    seoTitle: "Bonifico parlante e ritenuta 11%: guida per artigiani",
    metaDescription: "Quando il cliente paga con bonifico parlante per le detrazioni la banca trattiene l'11% all'impresa. Come si calcola, come si recupera, cosa scrivere in fattura e nel preventivo.",
    category: "Business",
    publishedAt: "2026-12-04",
    readingTimeMin: 5,
    relatedSectors: ["edilizia", "idraulico", "elettricista", "serramentista"],
  },
  {
    slug: "cliente-non-paga-cosa-fare",
    title: "Cliente che non paga: cosa fare, dal sollecito al decreto ingiuntivo",
    seoTitle: "Cliente che non paga: cosa fare, passo per passo",
    metaDescription: "Il cliente non paga la fattura dei lavori? I passi in ordine: sollecito, diffida, interessi di mora, decreto ingiuntivo. E come scrivere preventivi che prevengono il problema.",
    category: "Business",
    publishedAt: "2026-12-04",
    readingTimeMin: 6,
    relatedSectors: ["edilizia", "idraulico", "elettricista", "imbianchino"],
  },
  {
    slug: "quanto-chiedere-all-ora-artigiano",
    title: "Quanto chiedere all'ora: come calcolare la tariffa oraria di un artigiano",
    seoTitle: "Tariffa oraria artigiano: come calcolare quanto chiedere",
    metaDescription: "Come calcolare la tariffa oraria giusta: ore davvero fatturabili, costi fissi, contributi, tasse e guadagno. Formula, esempio completo ed errori da evitare.",
    category: "Business",
    publishedAt: "2026-12-04",
    readingTimeMin: 6,
    relatedSectors: ["elettricista", "idraulico", "imbianchino", "muratore"],
  },
];
