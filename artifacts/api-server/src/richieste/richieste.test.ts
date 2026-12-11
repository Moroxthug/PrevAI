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

// FUNNEL-7 (prima FUNNEL-3)
import { impreseInZona, impresePrioritarie, type Candidata } from "./abbinamento.js";
import { noteLead } from "./inoltro.js";
import { RICHIESTA_PREZZO_CENTS, costoRichiestaCents, finePriorita, haPrioritaRichieste, puoPrendere } from "@workspace/config";

const impresa = (id: string, extra: Partial<Candidata> = {}): Candidata => ({
  userId: id,
  attive: true,
  mestieri: ["imbianchino"],
  province: ["BA"],
  ultimaRichiestaAt: null,
  subscriptionPlan: "monthly_starter",
  subscriptionStatus: "active",
  email: `${id}@impresa.example`,
  ...extra,
});
const richiesta = { lavoro: "imbianchino", provincia: "BA", email: "anna@example.it" };

describe("costo di una richiesta (FUNNEL-7)", () => {
  it("inclusa con Capomastro e Su misura attivi", () => {
    expect(costoRichiestaCents({ subscriptionPlan: "monthly_pro", subscriptionStatus: "active" })).toBe(0);
    expect(costoRichiestaCents({ subscriptionPlan: "monthly_elite", subscriptionStatus: "active" })).toBe(0);
  });
  it("5 € con Artigiano, Mastro, in prova, senza piano o con il piano scaduto", () => {
    expect(RICHIESTA_PREZZO_CENTS).toBe(500);
    expect(costoRichiestaCents({ subscriptionPlan: "monthly_starter", subscriptionStatus: "active" })).toBe(500);
    expect(costoRichiestaCents({ subscriptionPlan: "monthly_clienti", subscriptionStatus: "active" })).toBe(500);
    expect(costoRichiestaCents({ subscriptionPlan: "monthly_pro", subscriptionStatus: "trialing" })).toBe(500);
    expect(costoRichiestaCents({ subscriptionPlan: "monthly_pro", subscriptionStatus: "canceled" })).toBe(500);
    expect(costoRichiestaCents({ subscriptionPlan: null, subscriptionStatus: null })).toBe(500);
  });
});

describe("esclusiva Su misura (FUNNEL-7)", () => {
  const creata = new Date("2026-12-10T10:00:00Z");
  it("2 ore solo se in zona c'è un'impresa Su misura", () => {
    expect(finePriorita(creata, true)?.toISOString()).toBe("2026-12-10T12:00:00.000Z");
    expect(finePriorita(creata, false)).toBeNull();
  });
  it("durante l'esclusiva la prende solo Su misura; dopo, tutti", () => {
    const r = { prioritaFino: new Date("2026-12-10T12:00:00Z") };
    const elite = { subscriptionPlan: "monthly_elite", subscriptionStatus: "active" };
    const pro = { subscriptionPlan: "monthly_pro", subscriptionStatus: "active" };
    expect(haPrioritaRichieste(elite)).toBe(true);
    expect(haPrioritaRichieste(pro)).toBe(false);
    expect(puoPrendere(r, elite, new Date("2026-12-10T11:00:00Z"))).toBe(true);
    expect(puoPrendere(r, pro, new Date("2026-12-10T11:00:00Z"))).toBe(false);
    expect(puoPrendere(r, pro, new Date("2026-12-10T12:00:00Z"))).toBe(true);
    expect(puoPrendere({ prioritaFino: null }, pro)).toBe(true);
  });
});

describe("impreseInZona (FUNNEL-7)", () => {
  it("tutte quelle con stesso mestiere, provincia e interruttore acceso, con qualsiasi piano", () => {
    const viste = impreseInZona(
      [
        impresa("a"),
        impresa("b", { subscriptionPlan: null, subscriptionStatus: null }),
        impresa("c", { subscriptionPlan: "monthly_elite" }),
        impresa("d"),
        impresa("spenta", { attive: false }),
        impresa("altro-mestiere", { mestieri: ["idraulico"] }),
        impresa("altra-provincia", { province: ["MI"] }),
      ],
      richiesta,
    );
    expect(viste.map((s) => s.userId)).toEqual(["a", "b", "c", "d"]);
    expect(impresePrioritarie(viste).map((s) => s.userId)).toEqual(["c"]);
  });
  it("mai all'impresa del cliente stesso", () => {
    expect(impreseInZona([impresa("a", { email: "Anna@Example.it" })], richiesta)).toEqual([]);
  });
  it("nessuna impresa: lista vuota", () => {
    expect(impreseInZona([], richiesta)).toEqual([]);
  });
});

describe("noteLead", () => {
  it("dice lavoro, zona, tempi, descrizione, che è solo sua e il limite del consenso", () => {
    const n = noteLead({ lavoro: "imbianchino", provincia: "BA", cap: "70121", tempi: "1-3-mesi", descrizione: "Tinteggiare 80 mq." });
    expect(n).toContain("Tinteggiatura e pittura");
    expect(n).toContain("Bari (BA), CAP 70121");
    expect(n).toContain("Entro 1–3 mesi");
    expect(n).toContain("Tinteggiare 80 mq.");
    expect(n).toContain("nessun'altra impresa ha i contatti");
    expect(n).toContain("non usare i suoi dati per altro");
  });
});

// FUNNEL-4
import { celleVisibili, conteggiPubblici } from "@workspace/config";

describe("conteggi pubblici (D29)", () => {
  it("spenti senza la variabile, o con il servizio chiuso", () => {
    expect(conteggiPubblici({})).toBe(false);
    expect(conteggiPubblici({ RICHIESTE_CONTEGGI_PUBBLICI: "true", NODE_ENV: "production" })).toBe(false);
    expect(conteggiPubblici({ RICHIESTE_CONTEGGI_PUBBLICI: "true", RICHIESTE_CLIENTI_ATTIVE: "true", NODE_ENV: "development" })).toBe(true);
  });
  it("mostra solo celle da 5 in su, dalla più grande, mai lavori sconosciuti", () => {
    const c = celleVisibili([
      { provincia: "BA", lavoro: "imbianchino", richieste: 4 },
      { provincia: "MI", lavoro: "idraulico", richieste: 5 },
      { provincia: "RM", lavoro: "elettricista", richieste: 12 },
      { provincia: "TO", lavoro: "astronauta", richieste: 40 },
    ]);
    expect(c.map((x) => `${x.provincia}-${x.richieste}`)).toEqual(["RM-12", "MI-5"]);
  });
});
