// PREZZARIO-2: le voci di un prezzario regionale, divise per lavoro.
import { Link, useParams } from "wouter";
import { Cita, CosaSono, Fonti, InvitoPreventivo, Testata } from "@/components/prezzi/parti";
import { FONTI_PREZZARI } from "@/data/prezzari/fonti";
import { REGIONI_PREZZI } from "@/data/prezzari/pagine";
import { csvDi, lavorazioniDi, paginePerGruppo, pathPagina, pathRegione, percento, prezzo, testaRegione, unita, variazioneAnnua, vociDi } from "@/lib/prezzi-ufficiali";
import { NonTrovata } from "./[slug]";

export default function PrezziRegionePage() {
  const { regione } = useParams<{ regione: string }>();
  const r = REGIONI_PREZZI.find((x) => x === regione);
  if (!r) return <NonTrovata />;

  const f = FONTI_PREZZARI[r];
  const testa = testaRegione(r);
  const anno = variazioneAnnua(r);
  const altra = REGIONI_PREZZI.find((x) => x !== r)!;

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <Testata testa={testa} qui={`Prezzario ${f.regione}`} sopra={f.atto}>
        <p className="lead">Una scelta di voci per i lavori più richiesti dai privati, con il prezzo pubblicato dalla Regione. Il prezzario completo è nel file ufficiale. Vale {f.validita}.</p>
      </Testata>
      <main className="flex-1">
        <div className="wrap prz-corpo">
          <CosaSono regioni={[r]} />
          {anno && (
            <section>
              <h2 className="prz-h2">Cosa cambia rispetto al {anno.edizione}</h2>
              <p className="prz-testo">
                Abbiamo confrontato le {anno.voci} voci di questa pagina rimaste uguali nel testo: {anno.salite} sono salite e {anno.scese} sono scese. La variazione mediana è {percento(anno.mediana, 1)}: metà delle voci è cambiata di più, metà di meno.
              </p>
            </section>
          )}
          {paginePerGruppo().map(({ gruppo, pagine }) => {
            const righe = pagine.flatMap((p) => lavorazioniDi(p).flatMap((l) => vociDi(l, r).map((v) => ({ p, l, v }))));
            if (!righe.length) return null;
            return (
              <section key={gruppo}>
                <h2 className="prz-h2">{gruppo}</h2>
                <div className="card tbl-wrap">
                  <table className="tbl prz-tbl">
                    <thead>
                      <tr>
                        <th scope="col">Lavoro</th>
                        {anno && <th scope="col" className="prz-num prz-anno">{anno.edizione}</th>}
                        <th scope="col" className="prz-num">{f.edizione}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {righe.map(({ p, l, v }) => (
                        <tr key={`${l.id}:${v.codice}`}>
                          <td><Link href={`${pathPagina(p)}#${l.id}`}>{l.nome}</Link>{vociDi(l, r).length > 1 && <span className="t-sub">{v.testo.split(" — ").at(-1)}</span>}<span className="t-sub">{v.codice}</span></td>
                          {anno && <td className="prz-num prz-anno">{v.precedente ? prezzo(v.precedente) : "–"}</td>}
                          <td className="prz-num"><span className="t-amt">{prezzo(v)}</span><span className="t-sub">{unita(v.um)}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
          <Fonti regioni={[r]} />
          <Cita path={testa.path} regioni={[r]} csv={csvDi(`regione-${r}`)} />
          <p className="prz-testo">
            Vedi anche il <Link href={pathRegione(altra)}>prezzario {FONTI_PREZZARI[altra].regione} {FONTI_PREZZARI[altra].edizione}</Link> e <Link href="/prezzi/">tutti i lavori a confronto</Link>.
          </p>
        </div>
      </main>
      <InvitoPreventivo />
    </div>
  );
}
