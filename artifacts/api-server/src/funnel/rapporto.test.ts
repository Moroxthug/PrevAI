import { describe, it, expect } from "vitest";
import { percento, periodoFunnel } from "./rapporto.js";

describe("FUNNEL-6 rapporto", () => {
  it("il periodo è solo 7, 30 o 90 giorni (30 se manca o non vale)", () => {
    expect(periodoFunnel("7")).toBe(7);
    expect(periodoFunnel(90)).toBe(90);
    expect(periodoFunnel(undefined)).toBe(30);
    expect(periodoFunnel("365")).toBe(30);
    expect(periodoFunnel("1; drop table")).toBe(30);
  });
  it("percentuale intera, null senza totale", () => {
    expect(percento(2, 3)).toBe(67);
    expect(percento(0, 0)).toBeNull();
  });
});
