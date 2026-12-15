// PREZZARIO-2: i prezzi ufficiali di un gruppo di lavori, regione per regione.
import { Link, useParams } from "wouter";
import { ArrowRight, Calculator } from "lucide-react";
import { Cita, CosaSono, Fonti, InvitoPreventivo, Testata } from "@/components/prezzi/parti";
import { FONTI_PREZZARI } from "@/data/prezzari/fonti";
import { PAGINE_PREZZI, REGIONI_PREZZI, trovaPagina } from "@/data/prezzari/pagine";
import { sectorLabel } from "@/data/seo-slugs";
import type { Lavorazione } from "@/data/prezzari/tipi";
import { ASSENZA, csvDi, differenza, lavorazioniDi, pathPagina, prezzo, testaLavori, unita, vociDi } from "@/lib/prezzi-ufficiali";

function Tabella({ l }: { l: Lavorazione }) {
  const d = differenza(l);
  return (
    <section id={l.id} className="prz-lavoro">
      <h2 className="prz-h2">{l.nome}</h2>
      <div className="card tbl-wrap">
        <table className="tbl prz-tbl prz-voci">
          <thead>
            <tr><th scope="col">Regione</th><th scope="col">Voce ufficiale</th><th scope="col" className="prz-num">Prezzo {unita(l.um)}</th></tr>
          </thead>
          <tbody>
            {REGIONI_PREZZI.map((r) => {
              const f = FONTI_PREZZARI[r], scelta = l.regioni[r];
              if ("assente" in scelta) {
                return (
                  <tr key={r}>
                    <th scope="row">{f.regione} <span className="t-sub">{f.edizione}</span></th>
                    <td colSpan={2} className="prz-assente">{ASSENZA[scelta.assente]}</td>
                  </tr>
                );
              }
              return vociDi(l, r).map((v) => (
                <tr key={v.codice}>
                  <th scope="row">{f.regione} <span className="t-sub">{f.edizione}</span></th>
                  <td>{v.testo}<span className="t-sub">{v.codice}</span></td>
                  <td className="t-amt prz-num">{prezzo(v)}</td>
                </tr>
              ));
            })}
          </tbody>
        </table>
      </div>
      {l.nota && <p className="prz-nota"><b>Attenzione:</b> {l.nota}</p>}
      {d !== null && <p className="prz-nota">{d === 0 ? "Il prezzo è quasi uguale nelle due regioni." : `In Puglia il prezzo è ${d > 0 ? "più alto" : "più basso"} del ${Math.abs(d)}% rispetto alla Toscana.`}</p>}
    </section>
  );
}

export default function PrezziLavoriPage() {
  const { slug } = useParams<{ slug: string }>();
  const p = trovaPagina(slug);
  if (!p) return <NonTrovata />;

  const testa = testaLavori(p);
  const lavori = lavorazioniDi(p);
  const vicine = PAGINE_PREZZI.filter((x) => x.gruppo === p.gruppo && x.slug !== p.slug);
  const ponteggio = lavori.some((l) => REGIONI_PREZZI.some((r) => vociDi(l, r).some((v) => !v.utileCompreso)));

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <Testata testa={testa} qui={p.nome} sopra={p.gruppo}>
        <p className="lead">{p.testo}</p>
      </Testata>
      <main className="flex-1">
        <div className="wrap prz-corpo">
          {ponteggio ? (
            <div className="notice prz-cosa">
              <p><b>Sono prezzi per lavori pubblici, IVA esclusa.</b> Comprendono le spese generali ma non l'utile d'impresa. Per un cliente privato sono un riferimento: il prezzo vero dipende da cantiere, altezza e durata.</p>
            </div>
          ) : (
            <CosaSono regioni={REGIONI_PREZZI} />
          )}
          {lavori.map((l) => <Tabella key={l.id} l={l} />)}
          <Fonti regioni={REGIONI_PREZZI} />
          <Cita path={testa.path} regioni={REGIONI_PREZZI} csv={csvDi(p.slug)} />
          <section>
            <h2 className="prz-h2">Continua da qui</h2>
            <div className="blog-links">
              {p.strumento && (
                <Link href={`/strumenti/${p.strumento.slug}/`} className="blog-link-pill"><Calculator className="h-3.5 w-3.5" aria-hidden="true" />{p.strumento.nome}</Link>
              )}
              {vicine.map((x) => (
                <Link key={x.slug} href={pathPagina(x)} className="blog-link-pill"><ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />{x.nome}</Link>
              ))}
              <Link href="/prezzi/" className="blog-link-pill"><ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />Tutti i lavori</Link>
            </div>
          </section>
        </div>
      </main>
      <InvitoPreventivo settore={{ slug: p.settore, nome: sectorLabel(p.settore).toLowerCase() }} />
    </div>
  );
}

export function NonTrovata() {
  return (
    <div className="wrap" style={{ textAlign: "center", paddingBlock: "clamp(80px, 10vw, 140px)" }}>
      <h1 className="h2">Prezzi non trovati</h1>
      <p className="lead" style={{ margin: "16px auto 32px" }}>L'indirizzo non corrisponde a nessun lavoro o regione dell'archivio.</p>
      <Link href="/prezzi/" className="btn btn-navy">Tutti i prezzi ufficiali</Link>
    </div>
  );
}
