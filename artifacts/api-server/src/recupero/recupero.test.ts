import { describe, it, expect } from "vitest";
import { RECUPERO_PAUSA_GIORNI, SEQUENZE, passoDovuto } from "./sequenze.js";
import { passiDisponibili } from "./email.js";

const GIORNO = 24 * 60 * 60 * 1000;
const inizio = new Date("2026-12-12T09:00:00Z");
const al = (giorni: number, ore = 0) => new Date(inizio.getTime() + giorni * GIORNO + ore * 3600_000);
const seq = SEQUENZE.primo_preventivo;

describe("FUNNEL-5 passoDovuto", () => {
  it("niente prima del giorno 1", () => {
    expect(passoDovuto(seq, inizio, [], al(0, 23))).toBeNull();
  });

  it("giorno 1, 4 e 10, una email per volta", () => {
    expect(passoDovuto(seq, inizio, [], al(1))).toBe(1);
    const dopo1 = [{ passo: 1, inviatoAt: al(1) }];
    expect(passoDovuto(seq, inizio, dopo1, al(3))).toBeNull();
    expect(passoDovuto(seq, inizio, dopo1, al(4))).toBe(2);
    const dopo2 = [...dopo1, { passo: 2, inviatoAt: al(4) }];
    expect(passoDovuto(seq, inizio, dopo2, al(9))).toBeNull();
    expect(passoDovuto(seq, inizio, dopo2, al(10))).toBe(3);
    expect(passoDovuto(seq, inizio, [...dopo2, { passo: 3, inviatoAt: al(10) }], al(12))).toBeNull();
  });

  it("se il cron ha saltato giorni manda solo il passo più avanti dovuto", () => {
    expect(passoDovuto(seq, inizio, [], al(5))).toBe(2);
    expect(passoDovuto(seq, inizio, [], al(11))).toBe(3);
  });

  it(`almeno ${RECUPERO_PAUSA_GIORNI} giorni fra due email, anche se il passo è dovuto`, () => {
    const tardi = [{ passo: 1, inviatoAt: al(3) }];
    expect(passoDovuto(seq, inizio, tardi, al(4))).toBeNull();
    expect(passoDovuto(seq, inizio, tardi, al(5))).toBe(2);
  });

  it("fuori dalla finestra non manda più niente", () => {
    expect(passoDovuto(seq, inizio, [], al(seq.finestraGiorni + 1))).toBeNull();
  });

  it("zona: una sola email dal giorno 2 della prova", () => {
    const z = SEQUENZE.zona;
    expect(passoDovuto(z, inizio, [], al(1))).toBeNull();
    expect(passoDovuto(z, inizio, [], al(2))).toBe(1);
    expect(passoDovuto(z, inizio, [{ passo: 1, inviatoAt: al(2) }], al(6))).toBeNull();
  });

  it("ogni passo ha il suo testo", () => {
    for (const [id, s] of Object.entries(SEQUENZE)) {
      expect(passiDisponibili(id as keyof typeof SEQUENZE)).toEqual(s.passi.map((p) => p.passo));
    }
  });
});
