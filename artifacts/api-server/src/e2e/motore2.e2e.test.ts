// MOTORE-2 (docs/PIANO-AZIONE.md riga 92) — da dove viene il prezzo di ogni voce, sul server vero:
//  - un preventivo generato dice la fonte di ogni voce a chi ci lavora, e cosa c'è da controllare;
//  - la fonte segue la voce quando l'impresa cambia un prezzo, toglie o aggiunge voci, e dopo «Rifai»;
//  - la legge solo l'impresa del preventivo; al cliente non arriva niente: né nel preventivo che
//    leggono PDF e pagina pubblica, né nella risposta della pagina pubblica;
//  - un preventivo scritto a mano non ha niente da dire.
// Il modello è finto e risponde quello che gli dice il test; rotte, database e scala dei prezzi sono veri.
import { describe, test, expect, beforeAll, afterAll, vi, type MockInstance } from "vitest";
import { openai } from "@workspace/integrations-openai-ai-server";
import { db, quotesTable, priceCatalogItemsTable, type QuoteChapter } from "@workspace/db";
import { eq } from "drizzle-orm";
import { startServer, stopServer, createOrg, cleanupAll, api, publicRef, seedQuote, type TestUser } from "./harness.js";

type ModelBody = { messages: { role: string; content: unknown }[]; response_format?: { type: string; json_schema?: { name: string } } };
type Voce = [descrizione: string, um: string, quantita: number, prezzo: number, rif: string | null];
type Fonte = { ci: number; vi: number; kind: string; label: string | null; proposedUnitPrice: number | null; check: boolean };

let reply: ((body: ModelBody) => string) | null = null;

const systemText = (body: ModelBody) => body.messages.filter((m) => m.role === "system").map((m) => String(m.content)).join("\n");
/** Il codice con cui il modello vede una riga di riferimento («codice | lavorazione | unità»). */
const codeOf = (body: ModelBody, name: string) => systemText(body).split("\n").find((l) => { const col = l.split(" | ")[1]; return col === name || col?.startsWith(`${name} (`); })?.split(" | ")[0] ?? null;
const answer = (voci: Voce[]) => JSON.stringify({
  titolo_riga1: "Analisi Economica e Computo Metrico Prezzato", titolo_riga2: "Rifacimento bagno", cliente: { nome: "", indirizzo: "" },
  descrizione_generale: "Rifacimento del bagno.",
  capitoli: [{ lettera: "A", titolo: "Opere", osservazione: "", voci: voci.map(([descrizione, um, quantita, prezzo_unitario, rif]) => ({ descrizione, um, quantita, prezzo_unitario, rif })) }],
  sconto_percentuale: 0, iva_percentuale: 22, condizioni_pagamento: ["50% all'accettazione", "50% a fine lavori"], note: "",
});

const INTONACO = "Intonaco civile su soffitti";
const RICHIESTA = "Rifacimento bagno di 6 mq: posa del gres a 38 euro al mq, 4 punti luce, intonaco nuovo sul soffitto";
/** Una voce per fonte: detta nella richiesta, listino, prezzario, stima. */
const bagno = (body: ModelBody): Voce[] => [
  ["Posa di piastrelle in gres porcellanato 60x60", "mq", 6, 38, null],
  ["Punto luce completo", "pz", 4, 55, codeOf(body, "Punto luce completo")],
  [INTONACO, "m²", 6, 28, codeOf(body, INTONACO)],
  ["Assistenza muraria agli impianti", "a corpo", 1, 400, null],
];
/** Niente di quello che serve solo all'editor. */
const SOLO_EDITOR = /"fonte"|"riferimento"|"daControllare"|"prezzoIa"|"scalato"|Prezzario Toscana|Listino: /;

describe("MOTORE-2 — da dove viene il prezzo di ogni voce", () => {
  let owner: TestUser;
  let other: TestUser;
  let quoteId: string;
  let model: MockInstance;
  let intonaco = 0;
  const fontiDi = (id: string, as: TestUser = owner) => as.api(`/api/quotes/${id}/price-sources`);

  beforeAll(async () => {
    await startServer();
    owner = await createOrg({ companyName: "Fonti Srl", province: "FI", profile: { city: "Firenze" } });
    other = await createOrg({ companyName: "Altra Fonti Srl", province: "FI", profile: { city: "Firenze" } });
    await db.insert(priceCatalogItemsTable).values({ userId: owner.userId, nome: "Punto luce completo", um: "cad", prezzoUnitario: "62.00" });
    model = vi.spyOn(openai.chat.completions, "create").mockImplementation((async (body: ModelBody) => {
      if (body.response_format?.json_schema?.name !== "preventivo" || !reply) throw new Error("Connection error.");
      return { model: "modello-di-prova", choices: [{ message: { content: reply(body) } }], usage: { prompt_tokens: 1000, completion_tokens: 400, total_tokens: 1400 } };
    }) as never);
  });

  afterAll(async () => {
    model.mockRestore(); // solo il nostro: gli altri file condividono i moduli
    await cleanupAll();
    await stopServer();
  });

  test("un preventivo generato dice la fonte di ogni voce e cosa c'è da controllare", async () => {
    reply = (body) => answer(bagno(body));
    const form = new FormData();
    form.set("rawInput", RICHIESTA);
    form.set("jobCity", "Firenze");
    const created = await owner.api("/api/quotes", { form });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    quoteId = created.body.id;
    intonaco = created.body.capitoli[0].voci[2].prezzoUnitario;
    expect(created.body.capitoli[0].voci.map((v: { prezzoUnitario: number }) => v.prezzoUnitario)).toEqual([38, 62, intonaco, 400]);

    const sources = await fontiDi(quoteId);
    expect(sources.status, JSON.stringify(sources.body)).toBe(200);
    expect(sources.body.available).toBe(true);
    const lines: Fonte[] = sources.body.lines;
    expect(lines.map((l) => [l.ci, l.vi, l.kind, l.check, l.proposedUnitPrice])).toEqual([
      [0, 0, "dettato", false, null], [0, 1, "listino", false, null], [0, 2, "prezzario", false, null], [0, 3, "ia", true, null],
    ]);
    expect(lines[1]!.label).toBe("Listino: Punto luce completo");
    expect(lines[2]!.label).toMatch(/^Prezzario Toscana \d{4}: Intonaco civile su soffitti/);
    expect(sources.body.counts).toEqual({ dettato: 1, listino: 1, prezzario: 1, ia: 1 });
    expect(sources.body.toCheck).toBe(1);
    expect(sources.body.warnings).toEqual([]);
  });

  test("la fonte segue la voce: prezzo cambiato, voce tolta, voce aggiunta, quantità fuori misura", async () => {
    const [quote] = await db.select().from(quotesTable).where(eq(quotesTable.id, quoteId));
    const capitoli: QuoteChapter[] = structuredClone(quote!.capitoli ?? []);
    capitoli[0]!.voci.splice(0, 1); // via la posa: le altre salgono di un posto
    capitoli[0]!.voci[0]!.prezzoUnitario = 70; // il punto luce non è più quello del listino
    capitoli[0]!.voci[1]!.quantita = 400; // 400 mq di intonaco in un bagno di 6
    capitoli[0]!.voci.push({ descrizione: "Sgombero e pulizia finale", um: "a.c.", quantita: 1, prezzoUnitario: 180, totale: 180 });
    const subtotale = Math.round((4 * 70 + 400 * intonaco + 400 + 180) * 100) / 100;
    const edited = await owner.api(`/api/quotes/${quoteId}`, { method: "PUT", body: { capitoli, subtotale, totale: Math.round(subtotale * 122) / 100 } });
    expect(edited.status, JSON.stringify(edited.body)).toBe(200);

    const sources = await fontiDi(quoteId);
    const lines: Fonte[] = sources.body.lines;
    expect(lines.map((l) => [l.vi, l.kind, l.check, l.proposedUnitPrice])).toEqual([
      [0, "modificato", false, 62], [1, "prezzario", false, null], [2, "ia", true, null], [3, "manuale", false, null],
    ]);
    expect(sources.body.counts).toEqual({ modificato: 1, prezzario: 1, ia: 1, manuale: 1 });
    expect(sources.body.warnings.map((w: { code: string; ci: number; vi: number }) => [w.code, w.ci, w.vi])).toEqual([["quantita_oltre_misura", 0, 1]]);

    // «Riprezza» del controllo prezzi riporta il punto luce al listino: torna la sua fonte
    const repriced = await owner.api(`/api/quotes/${quoteId}/reprice`, { body: { items: [{ chapter: "A", index: 0, unitPrice: 62 }] } });
    expect(repriced.status, JSON.stringify(repriced.body)).toBe(200);
    expect(((await fontiDi(quoteId)).body.lines as Fonte[])[0]).toMatchObject({ kind: "listino", label: "Listino: Punto luce completo", proposedUnitPrice: null });
  });

  test("dopo «Rifai» valgono le fonti della proposta nuova", async () => {
    reply = (body) => answer(bagno(body).slice(1, 3));
    const redone = await owner.api(`/api/quotes/${quoteId}/regenerate`, { body: {} });
    expect(redone.status, JSON.stringify(redone.body)).toBe(200);
    const sources = await fontiDi(quoteId);
    expect((sources.body.lines as Fonte[]).map((l) => [l.vi, l.kind])).toEqual([[0, "listino"], [1, "prezzario"]]);
    expect(sources.body.toCheck).toBe(0);
  });

  test("la legge solo l'impresa del preventivo", async () => {
    expect((await fontiDi(quoteId, other)).status).toBe(404);
    expect((await api(`/api/quotes/${quoteId}/price-sources`)).status).toBe(401);
    expect((await fontiDi("00000000-0000-0000-0000-000000000000")).status).toBe(404);
  });

  test("al cliente non arriva niente: né nel preventivo né nella pagina pubblica", async () => {
    // quello che leggono il PDF e la pagina del cliente è la riga del preventivo: lì la fonte non c'è
    const [quote] = await db.select().from(quotesTable).where(eq(quotesTable.id, quoteId));
    expect(JSON.stringify(quote)).not.toMatch(SOLO_EDITOR);
    const own = await owner.api(`/api/quotes/${quoteId}`);
    expect(own.status).toBe(200);
    expect(JSON.stringify(own.body)).not.toMatch(SOLO_EDITOR);

    const sent = await owner.api(`/api/quotes/${quoteId}/send-pdf-email`, { body: { toEmail: "cliente-motore2@e2e-test.invalid", clientName: "Cliente" } });
    expect(sent.status, JSON.stringify(sent.body)).toBe(200);
    const page = await api(`/api/public/quotes/${await publicRef({ id: quoteId, userId: owner.userId })}`);
    expect(page.status, JSON.stringify(page.body)).toBe(200);
    expect(JSON.stringify(page.body)).toContain("Punto luce completo");
    expect(JSON.stringify(page.body)).not.toMatch(SOLO_EDITOR);
  });

  test("un preventivo scritto a mano non ha niente da dire", async () => {
    const manual = await seedQuote(owner.userId);
    const sources = await fontiDi(manual.id);
    expect(sources.status).toBe(200);
    expect(sources.body).toEqual({ available: false, lines: [], counts: {}, toCheck: 0, warnings: [] });
  });
});
