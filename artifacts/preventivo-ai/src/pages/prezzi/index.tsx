// PREZZARIO-2: indice dell'archivio "Prezzi ufficiali dei lavori".
import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import { Cita, CosaSono, Fonti, InvitoPreventivo, Testata } from "@/components/prezzi/parti";
import { FONTI_PREZZARI } from "@/data/prezzari/fonti";
import { REGIONI_PREZZI } from "@/data/prezzari/pagine";
import { CSV_COMPLETO, paginePerGruppo, pathPagina, pathRegione, testaIndice, TOTALI } from "@/lib/prezzi-ufficiali";

export default function PrezziIndexPage() {
  const testa = testaIndice();
  return (
    <div className="flex flex-col min-h-screen bg-white">
      <Testata testa={testa} qui="Prezzi ufficiali" sopra="Gratis, senza registrazione">
        <p className="lead">
          I prezzi pubblicati dalle Regioni nei loro prezzari, divisi per lavoro. Ora ci sono {TOTALI.lavorazioni} lavorazioni di Toscana e Puglia, ognuna con il codice ufficiale e quello che comprende.
        </p>
      </Testata>
      <main className="flex-1">
        <div className="wrap prz-corpo">
          <CosaSono regioni={REGIONI_PREZZI} />
          {paginePerGruppo().map(({ gruppo, pagine }) => (
            <section key={gruppo}>
              <h2 className="prz-h2">{gruppo}</h2>
              <div className="blog-links">
                {pagine.map((p) => (
                  <Link key={p.slug} href={pathPagina(p)} className="blog-link-pill">
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    {p.nome}
                  </Link>
                ))}
              </div>
            </section>
          ))}
          <section>
            <h2 className="prz-h2">Per regione</h2>
            <div className="blog-links">
              {REGIONI_PREZZI.map((r) => (
                <Link key={r} href={pathRegione(r)} className="blog-link-pill">
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  Prezzario {FONTI_PREZZARI[r].regione} {FONTI_PREZZARI[r].edizione}
                </Link>
              ))}
            </div>
            <p className="prz-testo" style={{ marginTop: 14 }}>Le altre regioni arrivano quando i loro file e le loro licenze permettono di ripubblicare i prezzi.</p>
          </section>
          <Fonti regioni={REGIONI_PREZZI} />
          <Cita path={testa.path} regioni={REGIONI_PREZZI} csv={CSV_COMPLETO} />
          <p className="prz-testo">Hai un sito? In fondo alla pagina di ogni lavoro trovi il codice per mettere la tabella dei prezzi nel tuo articolo.</p>
        </div>
      </main>
      <InvitoPreventivo />
    </div>
  );
}
