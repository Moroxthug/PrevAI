// DOC-1 — scrive src/quotes/pdfFonts.generated.ts: i quattro pesi di Plus Jakarta Sans
// (il carattere del look «Sereno») in base64, così finiscono dentro il bundle e il PDF
// non dipende da file sul disco della funzione. Si rilancia solo se cambia il carattere:
//   node scripts/pdf-fonts.ts
// Fonte: @fontsource/plus-jakarta-sans (SIL Open Font License 1.1, vedi licenses/).
// Si usano i .woff e non i .woff2: pdfkit ritaglia i glifi usati leggendo la tabella
// «glyf» così com'è, e nei .woff2 è trasformata.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const pkgJson = require.resolve("@fontsource/plus-jakarta-sans/package.json");
const version = (JSON.parse(readFileSync(pkgJson, "utf8")) as { version: string }).version;
const files = path.join(path.dirname(pkgJson), "files");

const WEIGHTS = [400, 500, 600, 700] as const;
const lines = WEIGHTS.map((w) => {
  const b64 = readFileSync(path.join(files, `plus-jakarta-sans-latin-${w}-normal.woff`)).toString("base64");
  return `  "pjs-${w}.woff":\n    "${b64}",`;
});

const out = `// GENERATO da scripts/pdf-fonts.ts: non modificare a mano.
// Plus Jakarta Sans, sottoinsieme latino, pesi ${WEIGHTS.join(", ")} (da @fontsource/plus-jakarta-sans ${version}).
// Copyright 2020 The Plus Jakarta Sans Project Authors (https://github.com/tokotype/PlusJakartaSans).
// SIL Open Font License 1.1: il testo è in artifacts/api-server/licenses/PlusJakartaSans-OFL.txt.
export const SERENO_FONT_FILES: Record<string, string> = {
${lines.join("\n")}
};
`;
const target = path.join(here, "../src/quotes/pdfFonts.generated.ts");
writeFileSync(target, out);
console.log(`scritto ${path.relative(process.cwd(), target)} (${Math.round(out.length / 1024)} kB)`);
