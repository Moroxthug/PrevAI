// V2-4 — incentivi v1 sulla struttura QuoteAI, sopra HTTP e contro lo staging:
//  • il catalogo di default viene seminato su un DB vuoto (statali + regionali + comunali)
//  • GET /api/public/incentives filtra per regione/comune/categoria come si aspetta il widget v1
//  • POST /api/public/quotes/:id/incentives calcola i bonus, li salva in clientData.incentivesData
//    (stesse chiavi dei preventivi storici in prod) e manda le due email con il riepilogo
//  • GET /api/public/quotes/:id/incentives (pagina /p/:id) propone i bandi della regione del cantiere
//  • il tick cron chiude i bandi scaduti e ri-verifica gli altri senza AI raggiungibile

import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { db, quotesTable, businessProfilesTable, incentivesCatalogTable, type QuoteClientData } from "@workspace/db";
import { inArray, eq } from "drizzle-orm";
import "../automations/index.js";
import { startServer, stopServer, createOrg, seedQuote, cleanupAll, api, daysAgo, publicRef } from "./harness.js";
import { sentEmails } from "./mailbox.js";
import { aliquoteDetrazione } from "../incentives/calc.js";

// I bandi veri scadono e il cron li chiude: le prove sul territorio usano bandi propri, senza scadenza. Uno non è verificato a mano: non deve uscire mai (WIDGET-1).
const CODICI_E2E = ["E2E_MILANO", "E2E_LOMBARDIA_EFF", "E2E_NON_VERIFICATO", "E2E_SCADUTO"];
const togliBandiE2e = () => db.delete(incentivesCatalogTable).where(inArray(incentivesCatalogTable.codice, CODICI_E2E));

describe("incentivi v1: catalogo, widget, pagina pubblica, cron", () => {
  beforeAll(async () => {
    await startServer();
    // La prima lettura semina il catalogo se è vuoto: i bandi di prova vanno aggiunti dopo.
    await api("/api/public/incentives");
    await togliBandiE2e();
    await db.insert(incentivesCatalogTable).values([
      { level: "comunale", codice: "E2E_MILANO", titolo: "Bando Comune di Milano (prova e2e)", descrizione: "x", regione: "Lombardia", comune: "Milano", categoriaIntervento: "tutti", tipoAgevolazione: "fondo_perduto", massimaleContributo: "3000.00", humanVerified: true },
      { level: "regionale", codice: "E2E_LOMBARDIA_EFF", titolo: "Bando Regione Lombardia (prova e2e)", descrizione: "x", regione: "Lombardia", categoriaIntervento: "efficienza_energetica", tipoAgevolazione: "fondo_perduto", massimaleContributo: "5000.00", humanVerified: true },
      { level: "comunale", codice: "E2E_NON_VERIFICATO", titolo: "Bando inventato (prova e2e)", descrizione: "x", regione: "Lombardia", comune: "Milano", categoriaIntervento: "tutti", tipoAgevolazione: "fondo_perduto", massimaleContributo: "9000.00" },
    ]);
  });
  afterAll(async () => {
    await togliBandiE2e();
    await cleanupAll();
    await stopServer();
  });

  test("GET /api/public/incentives: statali sempre, regionali/comunali per territorio, categoria compatibile", async () => {
    const all = await api("/api/public/incentives");
    expect(all.status, JSON.stringify(all.body)).toBe(200);
    expect(all.body.success).toBe(true);
    const codici = all.body.incentives.map((i: { codice: string }) => i.codice);
    expect(codici).toEqual(expect.arrayContaining(["BONUS_CASA_50", "ECOBONUS_65", "CONTO_TERMICO_30"]));
    expect(codici).not.toContain("BARRIERE_75"); // finito il 31/12/2025 (migrazione 0036)
    for (const inc of all.body.incentives) {
      expect(["statale", "regionale", "comunale"]).toContain(inc.level);
      expect(inc).not.toHaveProperty("province");
      expect(inc).not.toHaveProperty("incomeTested");
    }

    expect(all.body.incentives.filter((i: { level: string; humanVerified: boolean }) => i.level !== "statale" && !i.humanVerified)).toEqual([]);

    const lombardia = await api("/api/public/incentives?regione=Lombardia&categoria=efficienza_energetica");
    const lomb = lombardia.body.incentives as { level: string; regione: string | null; codice: string }[];
    expect(lomb.some((i) => i.codice === "E2E_LOMBARDIA_EFF")).toBe(true);
    expect(lomb.every((i) => i.level === "statale" || i.regione === "Lombardia")).toBe(true);

    const piemonte = await api("/api/public/incentives?regione=Piemonte&categoria=tinteggiatura");
    const piem = piemonte.body.incentives as { level: string; codice: string }[];
    // Tinteggiatura: solo i bandi "tutti"/"ristrutturazione" — il bando caldaie (efficienza) resta fuori
    expect(piem.some((i) => i.codice === "PIEMONTE_CALDAIE")).toBe(false);
    expect(piem.some((i) => i.codice.startsWith("E2E_"))).toBe(false); // i bandi della Lombardia non escono in Piemonte
    expect(piem.some((i) => i.codice === "BONUS_CASA_50")).toBe(true);
    expect(piem.some((i) => i.codice === "ECOBONUS_65")).toBe(false);
  });

  test("POST /api/public/quotes/:id/incentives: calcolo v1, salvataggio nel preventivo, email", async () => {
    const org = await createOrg({ companyName: "Impresa Incentivi" });
    const quote = await seedQuote(org.userId, { clientEmail: "cliente-incentivi@e2e-test.invalid" });
    // SEC-4: only the widget that just made the quote, with the company's widget key.
    const widgetKey = `pk_e2e_${org.userId}`;
    await db.update(businessProfilesTable).set({ apiKey: widgetKey }).where(eq(businessProfilesTable.userId, org.userId));
    const calc = { tipoImmobile: "prima_casa", obiettivoLavori: "ristrutturazione", fasciaIsee: "sotto_30k", regione: "Lombardia", cap: "20100", totalePreventivo: 10000 };
    expect((await api(`/api/public/quotes/${quote.id}/incentives`, { method: "POST", body: calc, headers: { "x-api-key": widgetKey } })).status).toBe(404); // not from the widget
    await db.update(quotesTable).set({ source: "widget" }).where(eq(quotesTable.id, quote.id));
    expect((await api(`/api/public/quotes/${quote.id}/incentives`, { method: "POST", body: calc })).status).toBe(404); // no key
    expect((await api(`/api/public/quotes/${quote.id}/incentives`, { method: "POST", body: calc, headers: { "x-api-key": "pk_someone_else" } })).status).toBe(404);
    const before = sentEmails.length;

    const res = await api(`/api/public/quotes/${quote.id}/incentives`, {
      method: "POST",
      headers: { "x-api-key": widgetKey },
      body: { tipoImmobile: "prima_casa", obiettivoLavori: "ristrutturazione", fasciaIsee: "sotto_30k", regione: "Lombardia", cap: "20100", totalePreventivo: 10000 },
    });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      quoteId: quote.id,
      totaleLavori: 10000,
      scontoIvaStimato: 1200, // IVA al 10 invece del 22 su 10.000
      // Sulla spesa IVA compresa (11.000), con l'aliquota dell'anno: 50 % nel 2026, 36 % dal 2027.
      detrazioneFiscaleDecennale: 11000 * aliquoteDetrazione(new Date().getFullYear()).primaCasa,
      detrazioneFiscaleAnnua: 1100 * aliquoteDetrazione(new Date().getFullYear()).primaCasa,
      bonusStataleHumanVerified: false,
    });
    expect(res.body.bonusStataleApplicato).toMatch(/^Bonus ristrutturazione \d+% sulla prima casa/);
    // CAP di Milano + ISEE basso → bando comunale di Milano maggiorato del 25 % (3000 → 3750)
    expect(res.body.bandoRegionaleApplicato).toMatch(/Comune di Milano/);
    expect(res.body.esborsoImmediatoStimato).toBe(11000 - 3750); // la detrazione non si sottrae

    const [row] = await db.select().from(quotesTable).where(eq(quotesTable.id, quote.id));
    const cd = row!.clientData as QuoteClientData;
    expect(cd.nome).toBe("Giulia Cliente"); // il resto del blocco cliente non viene toccato
    expect(cd.incentivesData).toMatchObject({ tipoImmobile: "prima_casa", regione: "Lombardia", cap: "20100", scontoIvaStimato: 1200, esborsoImmediatoStimato: 7250 });
    expect(Object.keys(cd.incentivesData!)).toEqual(expect.arrayContaining(["bonusStataleApplicato", "bandoRegionaleApplicato", "detrazioneFiscaleDecennale", "detrazioneFiscaleAnnua"]));

    // Due email: all'impresa (riepilogo con esborso) e al cliente
    await new Promise((r) => setTimeout(r, 200));
    const nuove = sentEmails.slice(before);
    expect(nuove.length).toBeGreaterThanOrEqual(2);
    const alImpresa = nuove.find((m) => m.to.some((t) => t.startsWith("owner-"))); // email del profilo impresa (createOrg)
    const alCliente = nuove.find((m) => m.to.includes("cliente-incentivi@e2e-test.invalid"));
    expect(alImpresa?.html).toMatch(/AGEVOLAZIONI|Agevolazioni/);
    expect(alImpresa?.html).toMatch(/ESBORSO IMMEDIATO STIMATO/);
    expect(alCliente?.html).toMatch(/Agevolazioni potenzialmente applicabili/);

    // Il PDF del preventivo (con il box incentivi) si genera senza errori
    const pdf = await org.api(`/api/quotes/${quote.id}/generate-pdf`, { method: "POST", body: {} });
    expect(pdf.status, JSON.stringify(pdf.body)).toBe(200);
    expect(pdf.body.pdfUrl).toBeTruthy();

    expect((await api(`/api/public/quotes/00000000-0000-0000-0000-000000000000/incentives`, { method: "POST", body: {} })).status).toBe(404);
  });

  test("GET /api/public/quotes/:id/incentives (pagina /p/:id): bandi della regione del cantiere", async () => {
    const org = await createOrg();
    const quote = await seedQuote(org.userId, { province: "MI" }); // MI → Lombardia, città Milano
    const res = await api(`/api/public/quotes/${await publicRef(quote)}/incentives`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const list = res.body.incentives as { level: string; titolo: string; regione?: string }[];
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((i) => ["statale", "regionale", "comunale"].includes(i.level))).toBe(true);
    // "Ristrutturazione cucina" → categoria ristrutturazione: il bando comunale "tutti" di Milano c'è, il regionale energetico no
    expect(list.some((i) => /Comune di Milano/.test(i.titolo))).toBe(true);
    expect(list.some((i) => /Regione Lombardia/.test(i.titolo))).toBe(false);
    expect(list.some((i) => /inventato/.test(i.titolo))).toBe(false);

    const napoli = await seedQuote(org.userId, { province: "NA" });
    const campania = (await api(`/api/public/quotes/${await publicRef(napoli)}/incentives`)).body.incentives as { level: string }[];
    expect(campania.every((i) => i.level === "statale")).toBe(true);
  });

  test("cron: i bandi con scadenza superata vengono chiusi; gli altri ri-verificati senza AI", async () => {
    await db.insert(incentivesCatalogTable).values({
      level: "regionale", codice: "E2E_SCADUTO", titolo: "Bando scaduto e2e", descrizione: "x", regione: "Lazio",
      tipoAgevolazione: "fondo_perduto", scadenza: daysAgo(3), stato: "active",
    });
    const tick = await api("/api/cron/tick", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
    expect(tick.status, JSON.stringify(tick.body)).toBe(200);
    expect(tick.body.incentives.closed).toBeGreaterThanOrEqual(1);
    expect(tick.body.incentives.checked).toBeGreaterThan(0);
    const [row] = await db.select().from(incentivesCatalogTable).where(eq(incentivesCatalogTable.codice, "E2E_SCADUTO"));
    expect(row!.stato).toBe("closed");
    // Chiuso ⇒ sparisce dall'endpoint pubblico
    const pub = await api("/api/public/incentives?regione=Lazio");
    expect(pub.body.incentives.some((i: { codice: string }) => i.codice === "E2E_SCADUTO")).toBe(false);
  });
});
