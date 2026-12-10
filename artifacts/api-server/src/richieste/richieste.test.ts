// FUNNEL-2: chi può mandare una richiesta, e quando il servizio è aperto.
import { describe, expect, it } from "vitest";
import { RICHIESTE_CONSENSO_VERSIONE, richiesteAperte, scadenzaRichiesta } from "@workspace/config";
import { richiestaBody } from "../routes/public-richieste.js";

const valida = {
  lavoro: "imbianchino",
  provincia: "ba",
  cap: "70121",
  descrizione: "Tinteggiare un appartamento di 80 mq, tre camere e soggiorno.",
  tempi: "1-3-mesi",
  nome: "Anna Bianchi",
  email: "Anna@Example.it",
  telefono: "",
  consenso: true,
  consensoVersione: RICHIESTE_CONSENSO_VERSIONE,
  paginaOrigine: "/blog/quanto-costa-tinteggiatura-appartamento/?utm_source=x",
};

describe("richiesteAperte", () => {
  it("chiuso senza variabile", () => {
    expect(richiesteAperte({})).toBe(false);
    expect(richiesteAperte({ RICHIESTE_CLIENTI_ATTIVE: "1" })).toBe(false);
  });
  it("con il testo in bozza resta chiuso in produzione anche con la variabile accesa (D27)", () => {
    expect(RICHIESTE_CONSENSO_VERSIONE.endsWith("-bozza")).toBe(true);
    expect(richiesteAperte({ RICHIESTE_CLIENTI_ATTIVE: "true", NODE_ENV: "production" })).toBe(false);
    expect(richiesteAperte({ RICHIESTE_CLIENTI_ATTIVE: "true", NODE_ENV: "development" })).toBe(true);
  });
});

describe("richiestaBody", () => {
  it("accetta una richiesta completa e la normalizza", () => {
    const r = richiestaBody.parse(valida);
    expect(r.provincia).toBe("BA");
    expect(r.email).toBe("anna@example.it");
    expect(r.telefono).toBeNull();
    expect(r.paginaOrigine).toBe("/blog/quanto-costa-tinteggiatura-appartamento/");
  });
  it("senza consenso non passa", () => {
    expect(richiestaBody.safeParse({ ...valida, consenso: false }).success).toBe(false);
  });
  it("un testo di consenso diverso da quello attuale non passa", () => {
    expect(richiestaBody.safeParse({ ...valida, consensoVersione: "vecchio" }).success).toBe(false);
  });
  it("lavoro, provincia e CAP inventati non passano", () => {
    expect(richiestaBody.safeParse({ ...valida, lavoro: "astronauta" }).success).toBe(false);
    expect(richiestaBody.safeParse({ ...valida, provincia: "XX" }).success).toBe(false);
    expect(richiestaBody.safeParse({ ...valida, cap: "7012" }).success).toBe(false);
  });
  it("descrizione troppo corta non passa", () => {
    expect(richiestaBody.safeParse({ ...valida, descrizione: "pittura" }).success).toBe(false);
  });
});

describe("scadenzaRichiesta", () => {
  it("90 giorni dopo", () => {
    expect(scadenzaRichiesta(new Date("2026-12-10T00:00:00Z")).toISOString()).toBe("2027-03-10T00:00:00.000Z");
  });
});
