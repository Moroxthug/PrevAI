// MOTORE-1 (riga 90): i prezzari che usa il motore sono una copia ricavata dai dati di PREZZARIO-1.
// Se cambiano le corrispondenze o i valori e la copia non viene rigenerata, questo test fallisce:
//   pnpm --filter @workspace/api-server prezzario-motore
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "vitest";
import { OUTPUT_PATH, buildPrezzarioMotore } from "./prezzario-motore.js";

test("engine/prezzario-dati.ts è aggiornato ai dati dei prezzari", async () => {
  const expected = await buildPrezzarioMotore();
  const actual = readFileSync(OUTPUT_PATH, "utf8").replace(/\r\n/g, "\n");
  assert.equal(actual, expected.replace(/\r\n/g, "\n"), "Rigenera con: pnpm --filter @workspace/api-server prezzario-motore");
});
