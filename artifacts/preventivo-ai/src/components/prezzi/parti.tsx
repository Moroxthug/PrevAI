// PREZZARIO-2: i pezzi comuni alle pagine /prezzi/.
import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import { ArrowRight, Check, Copy, Download, Eye } from "lucide-react";
import { SeoHead } from "@/components/seo-head";
import { FONTI_PREZZARI, LICENZA_DATI_PREVAI } from "@/data/prezzari/fonti";
import type { RegioneImportata } from "@/data/prezzari/tipi";
import type { PaginaPrezzi } from "@/data/prezzari/pagine";
import { citazione, codiceIncorpora, pathIncorpora, type TestaPagina } from "@/lib/prezzi-ufficiali";

export function Testata({ testa, qui, sopra, children }: { testa: TestaPagina; qui: string; sopra?: string; children: ReactNode }) {
  return (
    <>
      <SeoHead title={testa.title} description={testa.description} canonical={`https://prevai.it${testa.path}`} jsonLd={testa.jsonLd} />
      <div className="wrap prz-crumbs">
        <nav aria-label="Percorso" className="crumbs">
          <Link href="/">Home</Link>
          <span className="crumb-sep" aria-hidden="true">/</span>
          {qui !== "Prezzi ufficiali" && (
            <>
              <Link href="/prezzi/">Prezzi ufficiali</Link>
              <span className="crumb-sep" aria-hidden="true">/</span>
            </>
          )}
          <span className="crumb-current" aria-current="page">{qui}</span>
        </nav>
      </div>
      <header className="wrap prz-head">
        {sopra && <p className="eyebrow grey" style={{ marginBottom: 14 }}>{sopra}</p>}
        <h1>{testa.h1}</h1>
        {children}
      </header>
    </>
  );
}

/** Cosa sono questi prezzi: va su ogni pagina, prima dei numeri. */
export function CosaSono({ regioni }: { regioni: readonly RegioneImportata[] }) {
  const fonti = regioni.map((r) => FONTI_PREZZARI[r]);
  return (
    <div className="notice prz-cosa">
      <p>
        <b>Sono prezzi per lavori pubblici, IVA esclusa.</b> Comprendono già le spese generali ({fonti.map((f) => `${f.speseGenerali}% in ${f.regione}`).join(", ")}) e l'utile d'impresa ({fonti[0].utile}%).
        Per un cliente privato sono un riferimento: il prezzo vero dipende da cantiere, quantità e materiali.
      </p>
    </div>
  );
}

export function Fonti({ regioni }: { regioni: readonly RegioneImportata[] }) {
  return (
    <section aria-labelledby="fonti">
      <h2 id="fonti" className="prz-h2">Da dove arrivano i prezzi</h2>
      <ul className="prz-fonti">
        {regioni.map((r) => {
          const f = FONTI_PREZZARI[r];
          return (
            <li key={r}>
              <b>{f.regione} {f.edizione}</b>: {f.atto}, valido {f.validita}.{" "}
              <a href={f.url} target="_blank" rel="noopener">File ufficiale</a>, licenza{" "}
              <a href={f.licenzaUrl} target="_blank" rel="noopener">{f.licenza}</a>.
              {f.forbice && r === "toscana" ? ` Dove trovi due cifre, sono il ${f.forbice}.` : ""}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Copia({ testo, etichetta, fatto }: { testo: string; etichetta: string; fatto: string }) {
  const [copiato, setCopiato] = useState(false);
  const copia = () =>
    navigator.clipboard.writeText(testo).then(
      () => {
        setCopiato(true);
        setTimeout(() => setCopiato(false), 2000);
      },
      () => undefined,
    );
  return (
    <button type="button" className="btn btn-sm btn-outline-navy" onClick={copia}>
      {copiato ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
      <span aria-live="polite">{copiato ? fatto : etichetta}</span>
    </button>
  );
}

export function Cita({ path, regioni, csv }: { path: string; regioni: readonly RegioneImportata[]; csv: string }) {
  const testo = citazione(path, regioni);
  return (
    <section aria-labelledby="cita">
      <h2 id="cita" className="prz-h2">Usa questi dati</h2>
      <p className="prz-testo">
        Puoi ripubblicarli gratis, anche per lavoro, con licenza <a href={LICENZA_DATI_PREVAI.url} target="_blank" rel="noopener">{LICENZA_DATI_PREVAI.nome}</a>: basta citare la fonte e mettere il link a questa pagina.
      </p>
      <blockquote className="prz-cita">{testo}</blockquote>
      <div className="prz-azioni">
        <Copia testo={testo} etichetta="Copia la citazione" fatto="Copiata" />
        <a className="btn btn-sm btn-outline-navy" href={csv} download>
          <Download className="h-4 w-4" aria-hidden="true" />
          Scarica il CSV
        </a>
      </div>
    </section>
  );
}

export function Incorpora({ p }: { p: PaginaPrezzi }) {
  const codice = codiceIncorpora(p);
  return (
    <section aria-labelledby="incorpora">
      <h2 id="incorpora" className="prz-h2">Metti la tabella nel tuo sito</h2>
      <p className="prz-testo">
        Incolla questo codice nella tua pagina: la tabella è gratis, senza cookie né script, e si aggiorna da sola quando escono i nuovi prezzari. Lascia il link alla fonte sotto la tabella.
      </p>
      <pre className="prz-cita prz-codice" tabIndex={0} aria-label="Codice da incollare"><code>{codice}</code></pre>
      <div className="prz-azioni">
        <Copia testo={codice} etichetta="Copia il codice" fatto="Copiato" />
        <a className="btn btn-sm btn-outline-navy" href={pathIncorpora(p)} target="_blank" rel="noopener">
          <Eye className="h-4 w-4" aria-hidden="true" />
          Guarda la tabella
        </a>
      </div>
    </section>
  );
}

export function InvitoPreventivo({ settore }: { settore?: { slug: string; nome: string } }) {
  return (
    <section className="cta on-dark">
      <div className="wrap cta-in">
        <h2>Fai il tuo preventivo partendo da questi prezzi</h2>
        <p>Descrivi il lavoro a PrevAI: prepara voci, quantità, IVA e totale in un PDF. I prezzi li decidi tu.</p>
        <div className="cta-actions">
          <Link href="/sign-up/" className="btn btn-white">
            Prova PrevAI gratis
            <ArrowRight className="h-4 w-4" />
          </Link>
          {settore && (
            <Link href={`/preventivi/${settore.slug}/`} className="cta-link light">
              Preventivo {settore.nome} <ArrowRight className="chev h-4 w-4" />
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
