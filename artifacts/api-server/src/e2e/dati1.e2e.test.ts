// DATI-1 (docs/PIANO-AZIONE.md riga 89) — cattura dei prezzi, sul server vero:
//  - alla creazione si tiene quello che ha proposto il sistema e il luogo del lavoro scritto dall'impresa;
//  - una bozza non lascia righe; l'invio, il PDF, «vinto», il sì e il no del cliente ne lasciano una per voce,
//    con l'origine del prezzo (scritto dall'impresa, proposta corretta, proposta lasciata, detto nella
//    richiesta, listino, documento), il luogo, la fascia d'importo e l'esito;
//  - un preventivo modificato dopo l'invio non cambia le righe finché non riparte o non si chiude;
//  - i preventivi di prima di DATI-1 entrano con origine «sconosciuta»; il giro del cron recupera quelli sfuggiti;
//  - un duplicato porta con sé l'originale; niente passa da un'impresa all'altra.
// L'IA nei test non risponde: il preventivo «vero» nasce dal computo scritto nella richiesta (che non
// passa dall'IA) e la proposta dell'IA si semina con la stessa funzione che usano le rotte.
import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { db, quotesTable, quoteAiOriginalsTable, priceObservationsTable, priceCatalogItemsTable, type QuoteChapter } from "@workspace/db";
import { asc, eq } from "drizzle-orm";
import { startServer, stopServer, createOrg, cleanupAll, seedQuote, api, publicRef, daysAgo, type TestUser } from "./harness.js";
import { saveAiOriginal, recordQuotePrices, runPriceObservationMaintenance } from "../quotes/priceCapture.js";

const chapter = (lettera: string, titolo: string, voci: [string, string, number, number][]): QuoteChapter => ({
  lettera, titolo, subtotale: voci.reduce((s, v) => s + v[2] * v[3], 0),
  voci: voci.map(([descrizione, um, quantita, prezzoUnitario]) => ({ descrizione, um, quantita, prezzoUnitario, totale: quantita * prezzoUnitario })),
});

const rowsOf = (quoteId: string) =>
  db.select().from(priceObservationsTable).where(eq(priceObservationsTable.quoteId, quoteId)).orderBy(asc(priceObservationsTable.chapterIndex), asc(priceObservationsTable.lineIndex));
const originalsOf = (quoteId: string) => db.select().from(quoteAiOriginalsTable).where(eq(quoteAiOriginalsTable.quoteId, quoteId));
const summary = (rows: Awaited<ReturnType<typeof rowsOf>>) => rows.map((r) => [r.description, r.origin, Number(r.unitPrice), r.proposedUnitPrice === null ? null : Number(r.proposedUnitPrice)]);

const COMPUTO = [
  "## 1. Demolizioni",
  "* Rimozione piastrelle esistenti: 20 mq × 18,00 €/mq = **360,00 €**",
  "* Trasporto macerie in discarica: 1 cad × 250,00 €/cad = **250,00 €**",
  "Subtotale Categoria: 610,00 €",
  "## 2. Finiture",
  "* Posa piastrelle gres 60x60: 20 mq × 45,00 €/mq = **900,00 €**",
  "* Tinteggiatura pareti: 80 mq × 9,00 €/mq = **720,00 €**",
  "* Battiscopa in legno: 30 ml × 12,00 €/ml = **360,00 €**",
  "Subtotale Categoria: 1.980,00 €",
].join("\n");

const PROPOSTA = [
  chapter("A", "Demolizioni", [["Rimozione piastrelle esistenti", "mq", 20, 18], ["Trasporto macerie in discarica", "a corpo", 1, 250]]),
  chapter("B", "Finiture", [["Posa piastrelle gres 60x60", "mq", 20, 45], ["Tinteggiatura pareti", "mq", 80, 9]]),
];

describe("DATI-1 — cattura dei prezzi", () => {
  let owner: TestUser;
  let other: TestUser;

  beforeAll(async () => {
    await startServer();
    owner = await createOrg({ companyName: "Dati Srl", province: "MB", profile: { city: "Seregno" } });
    other = await createOrg({ companyName: "Altra Srl" });
    await db.insert(priceCatalogItemsTable).values({ userId: owner.userId, nome: "Tinteggiatura pareti", um: "mq", prezzoUnitario: "10.00" });
  });

  afterAll(async () => {
    await cleanupAll();
    await stopServer();
  });

  test("dal computo scritto nella richiesta all'accettazione: originale, luogo, righe, revisione", async () => {
    const form = new FormData();
    form.set("rawInput", COMPUTO);
    form.set("jobCity", "  Bergamo ");
    const created = await owner.api("/api/quotes", { form });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const quoteId: string = created.body.id;
    expect(created.body.jobCity).toBe("Bergamo");
    expect(created.body.province).toBe("BG"); // un capoluogo dice la provincia da solo

    // l'originale: i prezzi vengono dal documento dell'impresa, non dall'IA
    const [original] = await originalsOf(quoteId);
    expect(original).toMatchObject({ userId: owner.userId, kind: "documento", channel: "web" });
    expect(original!.capitoli.flatMap((c) => c.voci.map((v) => v.prezzoUnitario))).toEqual([18, 250, 45, 9, 12]);

    // l'impresa ritocca: un prezzo cambiato, una voce portata al listino, una voce aggiunta
    const capitoli: QuoteChapter[] = structuredClone(created.body.capitoli);
    capitoli[0]!.voci[0]!.prezzoUnitario = 22;
    capitoli[1]!.voci[1]!.prezzoUnitario = 10;
    capitoli[1]!.voci.push({ descrizione: "Sigillatura giunti", um: "ml", quantita: 30, prezzoUnitario: 4, totale: 120 });
    const edited = await owner.api(`/api/quotes/${quoteId}`, { method: "PUT", body: { capitoli, subtotale: 2870, totale: 3501.4 } });
    expect(edited.status, JSON.stringify(edited.body)).toBe(200);

    // una bozza non dice niente sui prezzi
    expect(await recordQuotePrices(quoteId)).toBeNull();
    expect(await rowsOf(quoteId)).toHaveLength(0);

    const sent = await owner.api(`/api/quotes/${quoteId}/send-pdf-email`, { body: { toEmail: "cliente-dati1@e2e-test.invalid", clientName: "Cliente" } });
    expect(sent.status, JSON.stringify(sent.body)).toBe(200);
    const rows = await rowsOf(quoteId);
    expect(summary(rows)).toEqual([
      ["Rimozione piastrelle esistenti", "manuale", 22, 18], // il prezzo del suo documento, cambiato da lei
      ["Trasporto macerie in discarica", "documento", 250, 250],
      ["Posa piastrelle gres 60x60", "documento", 45, 45],
      ["Tinteggiatura pareti", "listino", 10, 9],
      ["Battiscopa in legno", "documento", 12, 12],
      ["Sigillatura giunti", "manuale", 4, null],
    ]);
    for (const r of rows) {
      expect(r).toMatchObject({ userId: owner.userId, outcome: "inviato", province: "BG", city: "Bergamo", region: "Lombardia", placeSource: "lavoro", sizeBand: "1k_5k", channel: "web" });
    }
    expect(rows[0]).toMatchObject({ chapterIndex: 0, lineIndex: 0, chapterTitle: "Demolizioni", unit: "mq" });
    expect(Number(rows[0]!.quoteSubtotal)).toBe(2870);

    // modificato dopo l'invio: finché non riparte, restano le righe della versione inviata
    capitoli[1]!.voci[0]!.prezzoUnitario = 50;
    const revised = await owner.api(`/api/quotes/${quoteId}`, { method: "PUT", body: { capitoli, subtotale: 2970, totale: 3623.4 } });
    expect(revised.status, JSON.stringify(revised.body)).toBe(200);
    expect(revised.body.revisionOpen).toBe(true);
    expect(await recordQuotePrices(quoteId)).toBeNull();
    expect(summary(await rowsOf(quoteId))[2]).toEqual(["Posa piastrelle gres 60x60", "documento", 45, 45]);

    // il luogo si può correggere dopo; un comune che non è capoluogo tiene la sigla data
    const moved = await owner.api(`/api/quotes/${quoteId}`, { method: "PUT", body: { jobCity: "Treviglio", jobProvince: "bg" } });
    expect(moved.status, JSON.stringify(moved.body)).toBe(200);
    expect(moved.body).toMatchObject({ jobCity: "Treviglio", province: "BG" });

    // «vinto»: il sì chiude il discorso anche con la revisione aperta, sul preventivo com'è adesso
    const won = await owner.api(`/api/quotes/${quoteId}/mark-won`, { method: "POST", body: {} });
    expect(won.status, JSON.stringify(won.body)).toBe(200);
    const after = await rowsOf(quoteId);
    expect(after).toHaveLength(6);
    expect(summary(after)[2]).toEqual(["Posa piastrelle gres 60x60", "manuale", 50, 45]);
    for (const r of after) expect(r).toMatchObject({ outcome: "accettato", city: "Treviglio", province: "BG", placeSource: "lavoro" });
  });

  test("la proposta dell'IA: lasciata, corretta, dettata nella richiesta, listino, aggiunta; poi il no del cliente", async () => {
    const quote = await seedQuote(owner.userId, { status: "draft" });
    await db.update(quotesTable).set({ rawInput: "Rifare il bagno: togliere le piastrelle, posa nuove a 45 euro al mq, tinteggiare 80 mq", capitoli: PROPOSTA, subtotale: "2230", totale: "2230", source: "whatsapp" }).where(eq(quotesTable.id, quote.id));
    await saveAiOriginal({ quoteId: quote.id, userId: owner.userId, kind: "ia", channel: "whatsapp", model: "gpt-4o-mini", capitoli: PROPOSTA });

    const capitoli: QuoteChapter[] = structuredClone(PROPOSTA);
    capitoli[0]!.voci[0]!.prezzoUnitario = 22;
    capitoli[1]!.voci[1]!.prezzoUnitario = 10;
    capitoli[1]!.voci.push({ descrizione: "Battiscopa in legno", um: "ml", quantita: 30, prezzoUnitario: 12, totale: 360 });
    expect((await owner.api(`/api/quotes/${quote.id}`, { method: "PUT", body: { capitoli, subtotale: 2750, totale: 2750 } })).status).toBe(200);

    const sent = await owner.api(`/api/quotes/${quote.id}/send-pdf-email`, { body: { toEmail: "cliente-dati1@e2e-test.invalid", clientName: "Cliente" } });
    expect(sent.status, JSON.stringify(sent.body)).toBe(200);
    const rows = await rowsOf(quote.id);
    expect(summary(rows)).toEqual([
      ["Rimozione piastrelle esistenti", "ai_corretta", 22, 18],
      ["Trasporto macerie in discarica", "ai", 250, 250],
      ["Posa piastrelle gres 60x60", "dettato", 45, 45],
      ["Tinteggiatura pareti", "listino", 10, 9],
      ["Battiscopa in legno", "manuale", 12, null],
    ]);
    // nessun luogo scritto: vale l'indirizzo del cliente
    for (const r of rows) expect(r).toMatchObject({ outcome: "inviato", province: "MI", city: "Milano", region: "Lombardia", placeSource: "cliente", sizeBand: "1k_5k", channel: "whatsapp" });

    const ref = await publicRef(quote);
    expect((await api(`/api/public/quotes/${ref}/decline`, { body: { reason: "Troppo caro" } })).status).toBe(200);
    const declined = await rowsOf(quote.id);
    expect(declined).toHaveLength(5);
    for (const r of declined) expect(r.outcome).toBe("rifiutato");

    // un duplicato porta con sé l'originale, così le voci copiate restano riconoscibili
    const copy = await owner.api(`/api/quotes/${quote.id}/duplicate`, { method: "POST", body: {} });
    expect(copy.status, JSON.stringify(copy.body)).toBe(201);
    const [copied] = await originalsOf(copy.body.id);
    expect(copied).toMatchObject({ userId: owner.userId, kind: "ia", channel: "whatsapp" });
    expect(await rowsOf(copy.body.id)).toHaveLength(0);
  });

  test("un preventivo di prima di DATI-1: il sì del cliente lo registra con origine sconosciuta", async () => {
    const quote = await seedQuote(owner.userId, { status: "unlocked" });
    await db.update(quotesTable).set({ sentAt: daysAgo(3) }).where(eq(quotesTable.id, quote.id));
    const ref = await publicRef(quote);
    expect((await api(`/api/public/quotes/${ref}/accept`, { body: { nomeConferma: "Giulia Cliente" } })).status).toBe(200);
    const rows = await rowsOf(quote.id);
    expect(summary(rows)).toEqual([
      ["Smontaggio cucina esistente", "sconosciuta", 4000, null],
      ["Posa mobili e piani", "sconosciuta", 6000, null],
    ]);
    for (const r of rows) expect(r).toMatchObject({ outcome: "accettato", unit: "corpo", province: "MI", placeSource: "cliente", sizeBand: "5k_20k" });
  });

  test("un preventivo scritto a mano: i prezzi sono dell'impresa, il luogo quello che ha scritto", async () => {
    const created = await owner.api("/api/quotes/manual", {
      body: {
        capitoli: [chapter("A", "Finiture", [["Tinteggiatura pareti", "mq", 60, 10], ["Rasatura a gesso", "mq", 60, 14]])],
        clientData: { nome: "Paolo Verdi", indirizzo: "Via Manzoni 4", city: "Lecco", province: "LC" },
        jobCity: "Monza",
      },
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body).toMatchObject({ jobCity: "Monza", province: "MB" });
    expect(await originalsOf(created.body.id)).toHaveLength(0);

    const pdf = await owner.api(`/api/quotes/${created.body.id}/generate-pdf`, { method: "POST", body: {} });
    expect(pdf.status, JSON.stringify(pdf.body)).toBe(200);
    const rows = await rowsOf(created.body.id);
    expect(summary(rows)).toEqual([
      ["Tinteggiatura pareti", "listino", 10, null],
      ["Rasatura a gesso", "manuale", 14, null],
    ]);
    for (const r of rows) expect(r).toMatchObject({ outcome: "inviato", province: "MB", city: "Monza", placeSource: "lavoro", sizeBand: "1k_5k" });
  });

  test("il giro del cron recupera un preventivo accettato fuori dalle rotte, una volta sola", async () => {
    // la firma del contratto segna il preventivo accettato senza passare da una rotta con l'aggancio
    const signed = await seedQuote(owner.userId, { status: "unlocked" });
    await db.update(quotesTable).set({ status: "accepted", acceptedAt: new Date() }).where(eq(quotesTable.id, signed.id));
    const draft = await seedQuote(owner.userId, { status: "draft" });
    // sbloccato ma mai uscito (con un abbonamento succede appena si apre): non conta
    const unlocked = await seedQuote(owner.userId, { status: "unlocked" });
    // il cliente ha aperto il link: è uscito
    const viewed = await seedQuote(owner.userId, { status: "unlocked" });
    await db.update(quotesTable).set({ firstViewedAt: new Date() }).where(eq(quotesTable.id, viewed.id));
    expect(await rowsOf(signed.id)).toHaveLength(0);

    await runPriceObservationMaintenance(5000, 120_000);
    const first = await rowsOf(signed.id);
    expect(first).toHaveLength(2);
    for (const r of first) expect(r).toMatchObject({ outcome: "accettato", origin: "sconosciuta" });
    expect(await rowsOf(draft.id)).toHaveLength(0);
    expect(await rowsOf(unlocked.id)).toHaveLength(0);
    expect(await recordQuotePrices(unlocked.id)).toBeNull();
    const seen = await rowsOf(viewed.id);
    expect(seen).toHaveLength(2);
    for (const r of seen) expect(r.outcome).toBe("inviato");

    // niente da rifare: le righe restano quelle
    await runPriceObservationMaintenance(5000, 120_000);
    expect((await rowsOf(signed.id)).map((r) => r.id)).toEqual(first.map((r) => r.id));

    // una modifica successiva le fa riscrivere al giro dopo
    await new Promise((r) => setTimeout(r, 20));
    await db.update(quotesTable).set({ note: "Ritoccato dopo la firma" }).where(eq(quotesTable.id, signed.id));
    const run = await runPriceObservationMaintenance(5000, 120_000);
    expect(run.quotes).toBeGreaterThanOrEqual(1);
    expect((await rowsOf(signed.id)).map((r) => r.id)).not.toEqual(first.map((r) => r.id));
  }, 180_000);

  test("niente passa da un'impresa all'altra", async () => {
    const mine = await db.select().from(priceObservationsTable).where(eq(priceObservationsTable.userId, owner.userId));
    expect(mine.length).toBe(19); // 6 + 5 + 2 + 2 + 2 + 2 voci dei sei preventivi usciti
    expect(await db.select().from(priceObservationsTable).where(eq(priceObservationsTable.userId, other.userId))).toHaveLength(0);
    expect(await db.select().from(quoteAiOriginalsTable).where(eq(quoteAiOriginalsTable.userId, other.userId))).toHaveLength(0);

    // l'altra impresa non può toccare il luogo di un preventivo non suo
    const quoteId = mine[0]!.quoteId;
    expect((await other.api(`/api/quotes/${quoteId}`, { method: "PUT", body: { jobCity: "Roma" } })).status).toBe(403);
    const [q] = await db.select({ jobCity: quotesTable.jobCity }).from(quotesTable).where(eq(quotesTable.id, quoteId));
    expect(q!.jobCity).not.toBe("Roma");
  });
});
