/**
 * Inoltro delle richieste dei clienti alle imprese (FUNNEL-2/3). Resta spento
 * finché il titolare non approva il testo privacy e il consenso (decisione D27):
 * fino ad allora nessun invito porta a /richiedi-preventivo/.
 *
 * FUNNEL-4: in un file a sé perché lo legge anche sitemap-routes.ts, che sta
 * nel pacchetto comune a tutte le pagine; funnel.ts porta con sé l'elenco
 * degli articoli e lì peserebbe su ogni schermata.
 */
export const RICHIESTE_CLIENTI_ATTIVE = false;
