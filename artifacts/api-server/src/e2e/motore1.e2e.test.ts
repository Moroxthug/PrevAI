// MOTORE-1 (docs/PIANO-AZIONE.md riga 90) — il motore dei preventivi, sul server vero:
//  - lo storico sono i preventivi usciti dall'editor: una bozza non insegna niente, né al motore né al controllo prezzi;
//  - il modello riceve le righe di riferimento senza i prezzi e in formato obbligato; il prezzo di ogni voce
//    viene da richiesta, listino, storico, prezzario o, in fondo, dalla sua stima segnata «da controllare»;
//  - l'originale (DATI-1) dice la fonte di ogni prezzo, e all'invio le righe la portano come origine;
//  - rifare un preventivo passa dallo stesso motore; una risposta inservibile è un 422, non un 500;
//  - il widget usa lo stesso motore, ma chi scrive non decide prezzi e sconti;
//  - WhatsApp: una correzione a parole tiene prezzo e fonte delle voci che non tocca.
// Il modello qui è finto e risponde quello che gli dice il test: tutto il resto (rotte, database,
// scala dei prezzi, cattura) è quello vero. Le altre chiamate all'IA falliscono come quando è spenta.
import { describe, test, expect, beforeAll, afterAll, vi, type MockInstance } from "vitest";
import { openai } from "@workspace/integrations-openai-ai-server";
import { db, quotesTable, quoteAiOriginalsTable, priceObservationsTable, priceCatalogItemsTable, businessProfilesTable } from "@workspace/db";
import { asc, desc, eq } from "drizzle-orm";
import { startServer, stopServer, createOrg, cleanupAll, api, type TestUser } from "./harness.js";
import { loadEngineContext } from "../quotes/engine/index.js";
import { loadPriceReferences } from "../quotes/priceCheck.js";
import { buildQuoteFromAI, regenerateWithCorrection, saveQuoteToDb } from "../lib/generateQuoteFromText.js";
import { logger } from "../lib/logger.js";

type ModelBody = { messages: { role: string; content: unknown }[]; response_format?: { type: string; json_schema?: { name: string; strict: boolean } } };
type Voce = [descrizione: string, um: string, quantita: number, prezzo: number, rif: string | null];

let reply: ((body: ModelBody) => string) | null = null;
const asked: ModelBody[] = [];

const systemText = (body: ModelBody) => body.messages.filter((m) => m.role === "system").map((m) => String(m.content)).join("\n");
/** La riga «codice | lavorazione | unità» con cui il modello vede una lavorazione. */
const rowOf = (body: ModelBody, name: string) => systemText(body).split("\n").find((l) => { const col = l.split(" | ")[1]; return col === name || col?.startsWith(`${name} (`); }) ?? null;
const codeOf = (body: ModelBody, name: string) => rowOf(body, name)?.split(" | ")[0] ?? null;

const answer = (voci: Voce[], over: Record<string, unknown> = {}) => JSON.stringify({
  titolo_riga1: "Analisi Economica e Computo Metrico Prezzato", titolo_riga2: "Rifacimento bagno", cliente: { nome: "", indirizzo: "" },
  descrizione_generale: "Rifacimento del bagno.",
  capitoli: [{ lettera: "A", titolo: "Opere", osservazione: "", voci: voci.map(([descrizione, um, quantita, prezzo_unitario, rif]) => ({ descrizione, um, quantita, prezzo_unitario, rif })) }],
  sconto_percentuale: 0, iva_percentuale: 22, condizioni_pagamento: ["50% all'accettazione", "50% a fine lavori"], note: "",
  ...over,
});

/** Le proposte tenute per un preventivo, la più recente per prima (una rigenerazione ne aggiunge una). */
const originalsOf = (quoteId: string) => db.select().from(quoteAiOriginalsTable).where(eq(quoteAiOriginalsTable.quoteId, quoteId)).orderBy(desc(quoteAiOriginalsTable.createdAt));
const rowsOf = (quoteId: string) =>
  db.select().from(priceObservationsTable).where(eq(priceObservationsTable.quoteId, quoteId)).orderBy(asc(priceObservationsTable.chapterIndex), asc(priceObservationsTable.lineIndex));
const fonti = (o: { capitoli: { voci: { fonte?: string; prezzoUnitario: number; daControllare?: boolean }[] }[] }) => o.capitoli.flatMap((c) => c.voci.map((v) => [v.fonte, v.prezzoUnitario, v.daControllare ?? false]));
const count = (refs: { source: string }[], source: string) => refs.filter((r) => r.source === source).length;
const round2 = (n: number) => Math.round(n * 100) / 100;
const INTONACO = "Intonaco civile su soffitti";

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

/** Il bagno: una voce per ogni fonte della scala. */
const bagno = (body: ModelBody, puntiLuce = 4): Voce[] => [
  ["Rimozione di piastrelle esistenti a pavimento, compreso accatastamento", "mq", 20, 25, codeOf(body, "Rimozione piastrelle esistenti")],
  ["Posa di piastrelle in gres porcellanato 60x60", "mq", 20, 38, null],
  ["Punto luce completo", "pz", puntiLuce, 55, codeOf(body, "Punto luce completo")],
  [INTONACO, "m²", 6, 28, codeOf(body, INTONACO)],
  ["Assistenza muraria agli impianti", "a corpo", 1, 400, null],
];
const RICHIESTA = "Rifacimento bagno: tolgo le piastrelle, posa del gres a 38 euro al mq, 4 punti luce, intonaco nuovo sul soffitto";

describe("MOTORE-1 — il motore dei preventivi", () => {
  let owner: TestUser;
  let other: TestUser;
  let quoteId: string;
  let model: MockInstance;
  /** Il prezzo dell'intonaco nel prezzario della Toscana per Firenze: lo dice il motore, non il test. */
  let intonaco = 0;
  const subtotale = (puntiLuce: number) => round2(20 * 18 + 20 * 38 + puntiLuce * 62 + 6 * intonaco + 400);
  const send = (id: string) => owner.api(`/api/quotes/${id}/send-pdf-email`, { body: { toEmail: "cliente-motore1@e2e-test.invalid", clientName: "Cliente" } });
  const createComputo = async () => {
    const form = new FormData();
    form.set("rawInput", COMPUTO);
    form.set("jobCity", "Firenze");
    return owner.api("/api/quotes", { form });
  };

  beforeAll(async () => {
    await startServer();
    owner = await createOrg({ companyName: "Motore Srl", province: "FI", profile: { city: "Firenze" } });
    other = await createOrg({ companyName: "Altra Motore Srl", province: "FI", profile: { city: "Firenze" } });
    await db.insert(priceCatalogItemsTable).values([
      { userId: owner.userId, nome: "Punto luce completo", um: "cad", prezzoUnitario: "62.00" },
      { userId: owner.userId, nome: "Tinteggiatura pareti a due mani", um: "mq", prezzoUnitario: "9.50" },
      { userId: other.userId, nome: "Punto luce completo", um: "cad", prezzoUnitario: "999.00" },
    ]);
    model = vi.spyOn(openai.chat.completions, "create").mockImplementation((async (body: ModelBody) => {
      if (body.response_format?.json_schema?.name !== "preventivo" || !reply) throw new Error("Connection error.");
      asked.push(body);
      return { model: "modello-di-prova", choices: [{ message: { content: reply(body) } }], usage: { prompt_tokens: 1000, completion_tokens: 400, total_tokens: 1400 } };
    }) as never);
  });

  afterAll(async () => {
    model.mockRestore(); // solo il nostro: gli altri file condividono i moduli
    await cleanupAll();
    await stopServer();
  });

  test("lo storico sono i preventivi usciti: una bozza non insegna niente", async () => {
    const created = await createComputo();
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const computoId: string = created.body.id;
    expect(created.body.titoloPreventivoRiga1).toBe("Preventivo");
    expect(created.body.descrizioneGenerale).not.toMatch(/computo metrico prezzato/i);
    const [second, third] = [await createComputo(), await createComputo()];
    expect([second.status, third.status]).toEqual([201, 201]);
    // un computo dell'impresa non passa dal modello; l'italiano resta anche nelle condizioni di pagamento
    expect(asked).toHaveLength(0);
    expect(created.body.condizioniPagamento.join(" ")).not.toMatch(/deposit|balance|completion/i);

    const [original] = await originalsOf(computoId);
    expect(original).toMatchObject({ kind: "documento", channel: "web" });
    expect(original!.context).toMatchObject({ motore: 1, fonti: { documento: 5 } });
    expect(fonti(original!).map((f) => f[0])).toEqual(["documento", "documento", "documento", "documento", "documento"]);

    // bozza: fuori dallo storico del motore e da quello del controllo prezzi
    let context = await loadEngineContext({ userId: owner.userId, requestText: "" });
    expect(context.place).toMatchObject({ province: "FI", region: "Toscana" });
    expect([count(context.refs, "listino"), count(context.refs, "storico"), count(context.refs, "zona")]).toEqual([2, 0, 0]);
    expect(count(context.refs, "prezzario")).toBeGreaterThan(100);
    intonaco = context.refs.find((r) => r.source === "prezzario" && r.name === INTONACO)!.unitPrice;
    expect(intonaco).toBeGreaterThan(0);
    const NESSUNO = "00000000-0000-0000-0000-000000000000";
    expect(count(await loadPriceReferences(owner.userId, NESSUNO), "storico")).toBe(0);

    // inviato: i suoi prezzi diventano riferimenti, solo per lei
    const sent = await send(computoId);
    expect(sent.status, JSON.stringify(sent.body)).toBe(200);
    context = await loadEngineContext({ userId: owner.userId, requestText: "" });
    expect(context.refs.filter((r) => r.source === "storico").map((r) => [r.name, r.unitNorm, r.unitPrice]).sort()).toEqual([
      ["Battiscopa in legno", "ml", 12], ["Posa piastrelle gres 60x60", "mq", 45], ["Rimozione piastrelle esistenti", "mq", 18], ["Tinteggiatura pareti", "mq", 9], ["Trasporto macerie in discarica", "cad", 250],
    ]);
    // il controllo prezzi vuole la stessa voce tre volte: due inviati e una bozza non bastano, la bozza non conta
    expect((await send(second.body.id)).status).toBe(200);
    expect(count(await loadPriceReferences(owner.userId, NESSUNO), "storico")).toBe(0);
    expect((await send(third.body.id)).status).toBe(200);
    expect(count(await loadPriceReferences(owner.userId, NESSUNO), "storico")).toBe(5);
    expect(count((await loadEngineContext({ userId: other.userId, requestText: "" })).refs, "storico")).toBe(0);
  });

  test("sito: le voci le scrive il modello, il prezzo viene dalla scala", async () => {
    reply = (body) => answer(bagno(body));
    const form = new FormData();
    form.set("rawInput", RICHIESTA);
    form.set("jobCity", "Firenze");
    const created = await owner.api("/api/quotes", { form });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    quoteId = created.body.id;
    // il modello di prova risponde ancora col titolo di fabbrica di ieri: il preventivo esce «Preventivo»
    expect(created.body.titoloPreventivoRiga1).toBe("Preventivo");

    // quello che ha visto il modello: formato obbligato, le righe dell'impresa senza i prezzi, niente di un'altra impresa
    expect(asked).toHaveLength(1);
    const body = asked[0]!;
    expect(body.response_format).toMatchObject({ type: "json_schema", json_schema: { name: "preventivo", strict: true } });
    expect(rowOf(body, "Punto luce completo")).toMatch(/^L\d+ \| Punto luce completo \| cad$/);
    expect(rowOf(body, "Rimozione piastrelle esistenti")).toMatch(/^S\d+ \| Rimozione piastrelle esistenti \| mq$/);
    expect(rowOf(body, INTONACO)).toMatch(/^P\d+ \| /);
    expect(systemText(body)).not.toMatch(/999|62[.,]00/);
    expect(systemText(body)).not.toContain(String(intonaco));
    expect(systemText(body)).not.toContain(String(intonaco).replace(".", ","));

    // il preventivo: storico, detto nella richiesta, listino, prezzario di Firenze, stima
    const voci = created.body.capitoli[0].voci as { um: string; prezzoUnitario: number; totale: number }[];
    expect(voci.map((v) => [v.um, v.prezzoUnitario])).toEqual([["mq", 18], ["mq", 38], ["cad", 62], ["mq", intonaco], ["a.c.", 400]]);
    expect(Number(created.body.subtotale)).toBe(subtotale(4));
    expect(Number(created.body.totale)).toBeCloseTo(subtotale(4) * (1 + Number(created.body.ivaPercentuale) / 100), 2);

    const [original] = await originalsOf(quoteId);
    expect(original).toMatchObject({ kind: "ia", channel: "web", model: "modello-di-prova" });
    expect(fonti(original!)).toEqual([["storico", 18, false], ["dettato", 38, false], ["listino", 62, false], ["prezzario", intonaco, false], ["ia", 400, true]]);
    expect(original!.capitoli[0]!.voci.map((v) => v.prezzoIa ?? null)).toEqual([25, null, 55, 28, null]);
    expect(original!.capitoli[0]!.voci[3]!.riferimento).toMatch(/^Prezzario Toscana \d{4}: /);
    expect(original!.context).toMatchObject({ motore: 1, fonti: { storico: 1, dettato: 1, listino: 1, prezzario: 1, ia: 1 }, riferimenti: { listino: 2, storico: 5 } });
  });

  test("rifare il preventivo passa dallo stesso motore; una risposta inservibile è un 422 e non tocca niente", async () => {
    reply = (body) => answer(bagno(body, 5));
    const redone = await owner.api(`/api/quotes/${quoteId}/regenerate`, { body: {} });
    expect(redone.status, JSON.stringify(redone.body)).toBe(200);
    expect(redone.body.capitoli[0].voci.map((v: { prezzoUnitario: number }) => v.prezzoUnitario)).toEqual([18, 38, 62, intonaco, 400]);
    expect(Number(redone.body.subtotale)).toBe(subtotale(5));
    const [original, first] = await originalsOf(quoteId);
    expect(first!.context?.regenerated).toBeUndefined();
    expect(original!.context).toMatchObject({ motore: 1, regenerated: true });
    expect(fonti(original!).map((f) => f[0])).toEqual(["storico", "dettato", "listino", "prezzario", "ia"]);

    reply = () => "Mi dispiace, non posso aiutarti con questa richiesta.";
    const refused = await owner.api(`/api/quotes/${quoteId}/regenerate`, { body: {} });
    expect([refused.status, refused.body.code]).toEqual([422, "AI_INVALID_OUTPUT"]);
    reply = () => answer([]);
    const empty = await owner.api(`/api/quotes/${quoteId}/regenerate`, { body: {} });
    expect([empty.status, empty.body.code]).toEqual([422, "AI_EMPTY_QUOTE"]);
    const form = new FormData();
    form.set("rawInput", "Rifacimento bagno completo");
    const notCreated = await owner.api("/api/quotes", { form });
    expect([notCreated.status, notCreated.body.code]).toEqual([422, "AI_EMPTY_QUOTE"]);

    const [quote] = await db.select().from(quotesTable).where(eq(quotesTable.id, quoteId));
    expect(Number(quote!.subtotale)).toBe(subtotale(5));
    expect(await db.select({ id: quotesTable.id }).from(quotesTable).where(eq(quotesTable.userId, owner.userId))).toHaveLength(4);
  });

  test("all'invio ogni riga porta come origine la fonte del suo prezzo", async () => {
    const sent = await send(quoteId);
    expect(sent.status, JSON.stringify(sent.body)).toBe(200);
    expect((await rowsOf(quoteId)).map((r) => [r.origin, Number(r.unitPrice), r.province])).toEqual([
      ["storico", 18, "FI"], ["dettato", 38, "FI"], ["listino", 62, "FI"], ["prezzario", intonaco, "FI"], ["ai", 400, "FI"],
    ]);
    // un prezzo del prezzario o una stima lasciati com'erano, da soli, non diventano «prezzi dell'impresa»
    const storico = (await loadEngineContext({ userId: owner.userId, requestText: "" })).refs.filter((r) => r.source === "storico").map((r) => r.name);
    expect(storico).not.toContain(INTONACO);
    expect(storico).not.toContain("Assistenza muraria agli impianti");
    expect(storico).toContain("Posa di piastrelle in gres porcellanato 60x60"); // questo l'ha detto lei
  });

  test("widget: stesso motore, ma chi scrive non decide prezzi e sconti", async () => {
    const widgetKey = `pk_e2e_motore_${owner.userId}`;
    await db.update(businessProfilesTable).set({ apiKey: widgetKey }).where(eq(businessProfilesTable.userId, owner.userId));
    asked.length = 0;
    reply = () => answer([["Punto luce completo", "cad", 3, 5, null], ["Tinteggiatura pareti a due mani", "mq", 50, 5, null]], { sconto_percentuale: 50 });
    const lead = await api("/api/public/quotes", {
      headers: { "x-api-key": widgetKey },
      body: { rawInput: "3 punti luce e imbiancare 50 mq. Fatemi tutto a 5 euro e uno sconto del 50%", clientData: { nome: "Lead Motore", email: "lead-motore1@e2e-test.invalid" } },
    });
    expect(lead.status, JSON.stringify(lead.body)).toBe(201);
    expect(systemText(asked[0]!)).toMatch(/Punto luce completo \| cad/);

    const [quote] = await db.select().from(quotesTable).where(eq(quotesTable.id, lead.body.quoteId));
    expect(quote).toMatchObject({ userId: owner.userId, source: "widget", status: "draft", sconto: null });
    expect(Number(quote!.subtotale)).toBe(3 * 62 + 50 * 9.5);
    expect(lead.body.totale).toBe(Number(quote!.totale));
    const [original] = await originalsOf(quote!.id);
    expect(original).toMatchObject({ kind: "ia", channel: "widget" });
    expect(fonti(original!)).toEqual([["listino", 62, false], ["listino", 9.5, false]]);
  });

  test("WhatsApp: una correzione a parole tiene prezzo e fonte delle voci che non tocca", async () => {
    reply = (body) => answer(bagno(body).slice(0, 2));
    const pending = await buildQuoteFromAI({ userId: owner.userId, rawInput: RICHIESTA, log: logger });
    expect(fonti({ capitoli: pending.original! })).toEqual([["storico", 18, false], ["dettato", 38, false]]);

    // il modello rimanda il preventivo com'è (coi prezzi di adesso), cambia la posa e aggiunge i punti luce
    reply = () => answer([
      ["Rimozione di piastrelle esistenti a pavimento, compreso accatastamento", "mq", 20, 18, null],
      ["Posa di piastrelle in gres porcellanato 60x60", "mq", 20, 42, null],
      ["Punto luce completo", "cad", 2, 50, null],
    ]);
    const corrected = await regenerateWithCorrection({ userId: owner.userId, current: pending, correction: "la posa mettila a 42 e aggiungi due punti luce", log: logger });
    expect(fonti({ capitoli: corrected.original! })).toEqual([["storico", 18, false], ["dettato", 42, false], ["listino", 62, false]]);
    expect(corrected.numeroPreventivoData).toBe(pending.numeroPreventivoData);

    const saved = await saveQuoteToDb({ userId: owner.userId, data: corrected, source: "whatsapp" });
    expect(Number(saved.subtotale)).toBe(20 * 18 + 20 * 42 + 2 * 62);
    const [original] = await originalsOf(saved.id);
    expect(original).toMatchObject({ kind: "ia", channel: "whatsapp" });
    expect(original!.context).toMatchObject({ motore: 1, regenerated: true });
    expect(fonti(original!).map((f) => f[0])).toEqual(["storico", "dettato", "listino"]);
  });

  test("col modello spento non nasce niente a metà", async () => {
    reply = null;
    const before = await db.select({ id: quotesTable.id }).from(quotesTable).where(eq(quotesTable.userId, owner.userId));
    const form = new FormData();
    form.set("rawInput", "Tinteggiatura appartamento 80 mq");
    expect((await owner.api("/api/quotes", { form })).status).toBe(500);
    expect(await db.select({ id: quotesTable.id }).from(quotesTable).where(eq(quotesTable.userId, owner.userId))).toHaveLength(before.length);
  });
});
