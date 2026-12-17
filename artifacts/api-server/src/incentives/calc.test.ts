// V2-4: il calcolatore v1 come funzione pura. I numeri attesi sono quelli che
// v1 ha scritto davvero in `client_data.incentivesData` dei preventivi in
// produzione (dump 2026-09-21), così la parità con v1 è verificata sui dati reali.
import assert from "node:assert/strict";
import { calcolaIncentiviPreventivo, comuneDaCap, riepilogoIncentivi, senzaBandoNonVerificato } from "./calc.js";
import type { IncentiveCatalogItem } from "@workspace/db";
import { test } from "vitest";

function item(overrides: Partial<IncentiveCatalogItem>): IncentiveCatalogItem {
  return {
    id: "id", userId: null, level: "statale", codice: "TEST", titolo: "Programma", descrizione: "desc", regione: null, comune: null,
    categoriaIntervento: "tutti", tipoAgevolazione: "detrazione_10_anni", percentualeMassima: "50.00", massimaleSpesa: null, massimaleContributo: null,
    requisitiIseeMax: null, scadenza: null, stato: "active", fonteUfficialeUrl: null, isVerifiedByAi: true, humanVerified: false, lastCheckedAt: null,
    createdAt: new Date(), updatedAt: new Date(), ...overrides,
  };
}

const catalog: IncentiveCatalogItem[] = [
  item({ codice: "BONUS_CASA_50", humanVerified: true }),
  item({ codice: "ECOBONUS_65" }),
  item({ codice: "BARRIERE_75" }),
  item({ codice: "LOMBARDIA_EFF_2026", level: "regionale", regione: "Lombardia", titolo: "Bando Efficienza Energetica e Riscaldamento Regione Lombardia 2026", tipoAgevolazione: "fondo_perduto", massimaleContributo: "5000.00", humanVerified: true }),
  item({ codice: "MILANO_FACCIATE_2026", level: "comunale", regione: "Lombardia", comune: "Milano", titolo: "Bando Comune di Milano - Rinnovo Facciate ed Efficienza Condominiale/Residenziale", tipoAgevolazione: "fondo_perduto", massimaleContributo: "3000.00", humanVerified: true }),
];

test("incentives/calc: prima casa, Lombardia, ISEE sotto 30k", () => {
  const r = calcolaIncentiviPreventivo({ totaleLavori: 11378, tipoImmobile: "prima_casa", obiettivoLavori: "ristrutturazione", fasciaIsee: "sotto_30k", regione: "Lombardia", cap: "", catalog, anno: 2026 });
  assert.equal(r.scontoIvaStimato, 1365); // 12 % dell'imponibile: IVA al 10 invece del 22
  assert.equal(r.importoBonusStatale, 6258); // 50 % di 12.516 (IVA compresa)
  assert.equal(r.detrazioneFiscaleAnnua, 626);
  assert.equal(r.importoBandoRegionale, 6250); // 5000 × 1,25 maggiorazione ISEE
  assert.equal(r.esborsoImmediatoStimato, 6266); // 12.516 − 6.250: la detrazione non si sottrae
  assert.equal(r.bonusStataleHumanVerified, true);
  assert.equal(r.bandoRegionaleHumanVerified, true);
  assert.equal(r.incentivesData.bonusStataleApplicato, "Bonus ristrutturazione 50% sulla prima casa del proprietario (Detrazione 10 anni; 36% per inquilini e familiari) (~€6258)"); // it-IT non raggruppa le migliaia sotto 5 cifre (CLDR)
  assert.equal(r.incentivesData.bandoRegionaleApplicato, "Bando Efficienza Energetica e Riscaldamento Regione Lombardia 2026 (Fondo Perduto) (~€6250)");
});

test("incentives/calc: CAP 20100 → bando comunale di Milano", () => {
  const r = calcolaIncentiviPreventivo({ totaleLavori: 6662, tipoImmobile: "prima_casa", obiettivoLavori: "ristrutturazione", fasciaIsee: "sopra_30k", regione: "Lombardia", cap: "20100", catalog, anno: 2026 });
  assert.equal(comuneDaCap("20100"), "Milano");
  assert.equal(r.scontoIvaStimato, 799);
  assert.equal(r.importoBonusStatale, 3664);
  assert.equal(r.esborsoImmediatoStimato, 4328);
  assert.equal(r.importoBandoRegionale, 3000); // il bando comunale (dal CAP) vince su quello regionale
});

test("incentives/calc: un bando locale non verificato a mano non si mostra e non si sottrae", () => {
  const nonVerificato = catalog.map((i) => ({ ...i, humanVerified: false }));
  const r = calcolaIncentiviPreventivo({ totaleLavori: 10000, tipoImmobile: "prima_casa", fasciaIsee: "sotto_30k", regione: "Lombardia", cap: "20100", catalog: nonVerificato });
  assert.equal(r.importoBandoRegionale, 0);
  assert.equal(r.esborsoImmediatoStimato, 11000); // la spesa IVA compresa, nient'altro
  assert.match(r.incentivesData.bandoRegionaleApplicato!, /^Nessun bando/);
});

test("incentives/calc: preventivi già salvati con un bando mai verificato", () => {
  const salvato = { scontoIvaStimato: 1138, esborsoImmediatoStimato: 3990, bandoRegionaleHumanVerified: false, bandoRegionaleApplicato: "Bando Lombardia 2026 (Fondo Perduto) (~€6250)" };
  const d = senzaBandoNonVerificato(salvato);
  assert.equal(d.bandoRegionaleApplicato, undefined);
  assert.equal(d.esborsoImmediatoStimato, 10240); // 11378 − 1138
  // Migliaia raggruppate, e chiavi delle primissime versioni.
  assert.equal(senzaBandoNonVerificato({ ...salvato, bandoRegionaleApplicato: "Bando X (~€12.500)" }).esborsoImmediatoStimato, 16490);
  assert.equal(senzaBandoNonVerificato({ bandoRegionaleApplicato: "Bando X", contributoRegionaleStimato: 5000, costoNettoStimato: 4000 }).costoNettoStimato, 9000);
  // Importo ignoto: meglio nessun esborso che uno sbagliato.
  assert.equal(senzaBandoNonVerificato({ ...salvato, bandoRegionaleApplicato: "Bando X" }).esborsoImmediatoStimato, undefined);
  // Verificato, o nessun bando: resta com'è.
  const ok = { ...salvato, bandoRegionaleHumanVerified: true };
  assert.equal(senzaBandoNonVerificato(ok), ok);
});

test("incentives/calc: aliquote 2026 e 2027 (Agenzia delle Entrate, legge di bilancio 2026)", () => {
  const calc = (tipoImmobile: string, obiettivoLavori: string, anno = 2026) => calcolaIncentiviPreventivo({ totaleLavori: 10000, tipoImmobile, obiettivoLavori, catalog, anno });
  // Ufficio: niente IVA agevolata né bonus ristrutturazione; l'ecobonus sì, al 36 % su 12.200.
  const ufficio = calc("ufficio", "ristrutturazione");
  assert.equal(ufficio.importoBonusStatale, 0);
  assert.equal(ufficio.scontoIvaStimato, 0);
  assert.equal(ufficio.esborsoImmediatoStimato, 12200);
  assert.match(ufficio.bonusStataleApplicato, /non applicabile/);
  assert.equal(calc("ufficio", "efficienza").importoBonusStatale, 4392);
  // Seconda casa e condominio: 36 %; ecobonus non più al 65 %.
  assert.equal(calc("seconda_casa", "efficienza").importoBonusStatale, 3960);
  assert.equal(calc("condominio", "ristrutturazione").importoBonusStatale, 3960);
  assert.equal(calc("prima_casa", "efficienza").bonusStataleCodice, "ECOBONUS_65");
  assert.equal(calc("prima_casa", "efficienza").importoBonusStatale, 5500);
  // Il 75 % per le barriere è finito il 31/12/2025: rientrano nella ristrutturazione.
  const barriere = calc("prima_casa", "barriere");
  assert.equal(barriere.bonusStataleCodice, "BONUS_CASA_50");
  assert.equal(barriere.importoBonusStatale, 5500);
  // Dal 2027: 36 % sulla prima casa, 30 % negli altri casi.
  assert.equal(calc("prima_casa", "ristrutturazione", 2027).importoBonusStatale, 3960);
  assert.equal(calc("seconda_casa", "ristrutturazione", 2027).importoBonusStatale, 3300);
});

test("incentives/calc: massimale 48.000 € e riepilogo email", () => {
  const r = calcolaIncentiviPreventivo({ totaleLavori: 200000, catalog, anno: 2026 });
  assert.equal(r.importoBonusStatale, 48000);
  assert.equal(r.detrazioneFiscaleAnnua, 4800);
  assert.equal(calcolaIncentiviPreventivo({ totaleLavori: 200000, tipoImmobile: "seconda_casa", catalog, anno: 2026 }).importoBonusStatale, 34560); // 36 % di 96.000
  const impresa = riepilogoIncentivi(r, { perImpresa: true });
  assert.match(impresa, /STIMA PRELIMINARE AGEVOLAZIONI/);
  assert.doesNotMatch(impresa, /Bando Regionale/);
  assert.match(riepilogoIncentivi(r, { perImpresa: false }), /Esborso immediato stimato/);
});
