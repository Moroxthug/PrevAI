// STRUMENTI-1: i moduli dei calcolatori gratuiti. I valori iniziali sono un
// esempio reale (lo stesso delle guide), così la pagina prerenderizzata mostra
// già un risultato e il crawler vede numeri sensati.
import { useId, useState, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  calcolaIva,
  calcolaMassetto,
  calcolaPiastrelle,
  calcolaPittura,
  calcolaRicarico,
  fmt,
  fmtEuro,
  num,
  type ModoPrezzo,
  type RegolaAperture,
  type TipoIntervento,
} from "@/lib/strumenti-calcoli";
import type { StrumentoSlug } from "@/data/strumenti";

// ─── Mattoncini comuni ──────────────────────────────────────────────────────

function Campo({ label, value, onChange, unit, hint }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  unit?: string;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="calc-input">
        <input id={id} type="text" inputMode="decimal" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
        {unit ? <span className="calc-unit" aria-hidden="true">{unit}</span> : null}
      </div>
      {hint ? <p className="calc-hint">{hint}</p> : null}
    </div>
  );
}

function Scelta<T extends string>({ label, value, onChange, options }: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: ReadonlyArray<{ value: T; label: string }>;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

function Spunta({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="calc-check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function Risultati({ children, nota }: { children: ReactNode; nota?: ReactNode }) {
  return (
    <div className="calc-results" aria-live="polite">
      <p className="label">Risultato</p>
      <dl>{children}</dl>
      {nota ? <p className="calc-hint" style={{ marginTop: 12 }}>{nota}</p> : null}
    </div>
  );
}

function Riga({ k, v, forte }: { k: string; v: string; forte?: boolean }) {
  return (
    <div className={forte ? "calc-row strong" : "calc-row"}>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

function Layout({ form, results }: { form: ReactNode; results: ReactNode }) {
  return (
    <div className="calc-grid">
      <div className="calc-form">{form}</div>
      {results}
    </div>
  );
}

// ─── Pittura ────────────────────────────────────────────────────────────────

interface StanzaStr { lunghezza: string; larghezza: string; altezza: string }
interface AperturaStr { larghezza: string; altezza: string; quantita: string }

function CalcoloPittura() {
  const [stanze, setStanze] = useState<StanzaStr[]>([{ lunghezza: "4", larghezza: "3,5", altezza: "2,7" }]);
  const [aperture, setAperture] = useState<AperturaStr[]>([
    { larghezza: "0,8", altezza: "2,1", quantita: "1" },
    { larghezza: "1,2", altezza: "1,4", quantita: "1" },
  ]);
  const [soffitto, setSoffitto] = useState(true);
  const [regola, setRegola] = useState<RegolaAperture>("tutte");
  const [mani, setMani] = useState("2");
  const [resa, setResa] = useState("10");
  const [secchio, setSecchio] = useState("14");
  const [scorta, setScorta] = useState("10");
  const [prezzo, setPrezzo] = useState("");

  const r = calcolaPittura({
    stanze: stanze.map((s) => ({ lunghezza: num(s.lunghezza), larghezza: num(s.larghezza), altezza: num(s.altezza) })),
    aperture: aperture.map((a) => ({ larghezza: num(a.larghezza), altezza: num(a.altezza), quantita: num(a.quantita) })),
    soffitto,
    regola,
    mani: num(mani),
    resa: num(resa),
    secchio: num(secchio),
    scorta: num(scorta),
    prezzoMq: num(prezzo),
  });

  const aggiornaStanza = (i: number, k: keyof StanzaStr, v: string) => setStanze((xs) => xs.map((s, j) => (j === i ? { ...s, [k]: v } : s)));
  const aggiornaApertura = (i: number, k: keyof AperturaStr, v: string) => setAperture((xs) => xs.map((a, j) => (j === i ? { ...a, [k]: v } : a)));

  return (
    <Layout
      form={
        <>
          <fieldset className="calc-set">
            <legend>Stanze (misure interne in metri)</legend>
            {stanze.map((s, i) => (
              <div key={i} className="calc-line">
                <span className="calc-line-n">{i + 1}</span>
                <Campo label="Lunghezza" unit="m" value={s.lunghezza} onChange={(v) => aggiornaStanza(i, "lunghezza", v)} />
                <Campo label="Larghezza" unit="m" value={s.larghezza} onChange={(v) => aggiornaStanza(i, "larghezza", v)} />
                <Campo label="Altezza" unit="m" value={s.altezza} onChange={(v) => aggiornaStanza(i, "altezza", v)} />
                <button type="button" className="calc-del" aria-label={`Togli la stanza ${i + 1}`} disabled={stanze.length === 1} onClick={() => setStanze((xs) => xs.filter((_, j) => j !== i))}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            <button type="button" className="calc-add" onClick={() => setStanze((xs) => [...xs, { lunghezza: "", larghezza: "", altezza: xs[xs.length - 1]?.altezza ?? "2,7" }])}>
              <Plus className="h-4 w-4" /> Aggiungi stanza
            </button>
            <Spunta label="Pitturo anche i soffitti" checked={soffitto} onChange={setSoffitto} />
          </fieldset>

          <fieldset className="calc-set">
            <legend>Porte e finestre</legend>
            {aperture.map((a, i) => (
              <div key={i} className="calc-line">
                <span className="calc-line-n">{i + 1}</span>
                <Campo label="Larghezza" unit="m" value={a.larghezza} onChange={(v) => aggiornaApertura(i, "larghezza", v)} />
                <Campo label="Altezza" unit="m" value={a.altezza} onChange={(v) => aggiornaApertura(i, "altezza", v)} />
                <Campo label="Quante" value={a.quantita} onChange={(v) => aggiornaApertura(i, "quantita", v)} />
                <button type="button" className="calc-del" aria-label={`Togli l'apertura ${i + 1}`} onClick={() => setAperture((xs) => xs.filter((_, j) => j !== i))}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            <button type="button" className="calc-add" onClick={() => setAperture((xs) => [...xs, { larghezza: "", altezza: "", quantita: "1" }])}>
              <Plus className="h-4 w-4" /> Aggiungi porta o finestra
            </button>
            <Scelta<RegolaAperture>
              label="Regola per le aperture"
              value={regola}
              onChange={setRegola}
              options={[
                { value: "tutte", label: "Detrai tutte le aperture" },
                { value: "oltre4", label: "Vuoto per pieno: detrai solo oltre 4 mq" },
                { value: "nessuna", label: "Non detrarre nulla" },
              ]}
            />
          </fieldset>

          <fieldset className="calc-set">
            <legend>Pittura</legend>
            <div className="calc-cols">
              <Campo label="Mani" value={mani} onChange={setMani} />
              <Campo label="Resa" unit="mq/l" value={resa} onChange={setResa} hint="Dalla scheda tecnica, di solito 8–12" />
              <Campo label="Secchio" unit="l" value={secchio} onChange={setSecchio} />
              <Campo label="Scorta" unit="%" value={scorta} onChange={setScorta} />
              <Campo label="Prezzo al mq (facoltativo)" unit="€/mq" value={prezzo} onChange={setPrezzo} />
            </div>
          </fieldset>
        </>
      }
      results={
        <Risultati nota="Scrivi nel preventivo quale regola hai usato per le aperture: è il motivo più comune per cui due offerte riportano mq diversi.">
          <Riga k="Pareti" v={`${fmt(r.pareti)} mq`} />
          {soffitto ? <Riga k="Soffitti" v={`${fmt(r.soffitti)} mq`} /> : null}
          <Riga k="Aperture detratte" v={`− ${fmt(r.apertureDetratte)} mq`} />
          <Riga k="Superficie da pitturare" v={`${fmt(r.mq)} mq`} forte />
          <Riga k="Pittura necessaria" v={`${fmt(r.litri, 1)} l`} />
          <Riga k="Con la scorta" v={`${fmt(r.litriConScorta, 1)} l`} />
          <Riga k="Secchi da comprare" v={String(r.secchi)} forte />
          {r.importo > 0 ? <Riga k="Importo (IVA esclusa)" v={fmtEuro(r.importo)} forte /> : null}
        </Risultati>
      }
    />
  );
}

// ─── Piastrelle ─────────────────────────────────────────────────────────────

const POSE = [
  { value: "8", label: "Dritta, formato medio (8%)" },
  { value: "10", label: "Sfalsata o a correre (10%)" },
  { value: "12", label: "Rivestimento bagno o cucina (12%)" },
  { value: "15", label: "Diagonale o grande formato (15%)" },
  { value: "18", label: "Spina di pesce, molti angoli (18%)" },
] as const;

function CalcoloPiastrelle() {
  const [modo, setModo] = useState<"misure" | "mq">("misure");
  const [lung, setLung] = useState("2,5");
  const [larg, setLarg] = useState("2");
  const [mq, setMq] = useState("5");
  const [sfrido, setSfrido] = useState("10");
  const [mqScatola, setMqScatola] = useState("1,44");
  const [scorta, setScorta] = useState(true);
  const [colla, setColla] = useState("4");
  const [sacco, setSacco] = useState("25");
  const [prezzo, setPrezzo] = useState("");

  const superficie = modo === "misure" ? num(lung) * num(larg) : num(mq);
  const r = calcolaPiastrelle({ mq: superficie, sfrido: num(sfrido), mqScatola: num(mqScatola), scorta, collaKgMq: num(colla), sacco: num(sacco), prezzoMq: num(prezzo) });

  return (
    <Layout
      form={
        <>
          <fieldset className="calc-set">
            <legend>Superficie</legend>
            <Scelta<"misure" | "mq"> label="Come la inserisci" value={modo} onChange={setModo} options={[{ value: "misure", label: "Lunghezza × larghezza" }, { value: "mq", label: "Mq già calcolati" }]} />
            {modo === "misure" ? (
              <div className="calc-cols">
                <Campo label="Lunghezza" unit="m" value={lung} onChange={setLung} />
                <Campo label="Larghezza" unit="m" value={larg} onChange={setLarg} />
              </div>
            ) : (
              <Campo label="Superficie netta" unit="mq" value={mq} onChange={setMq} hint="Per i rivestimenti: perimetro × altezza meno porte e finestre" />
            )}
          </fieldset>
          <fieldset className="calc-set">
            <legend>Posa e confezioni</legend>
            <Scelta label="Tipo di posa (sfrido)" value={POSE.some((p) => p.value === sfrido) ? sfrido : "custom"} onChange={(v) => v !== "custom" && setSfrido(v)} options={[...POSE, ...(POSE.some((p) => p.value === sfrido) ? [] : [{ value: "custom", label: `Personalizzato (${sfrido}%)` }])]} />
            <div className="calc-cols">
              <Campo label="Sfrido" unit="%" value={sfrido} onChange={setSfrido} />
              <Campo label="Mq per scatola" unit="mq" value={mqScatola} onChange={setMqScatola} hint="È scritto sulla scatola" />
            </div>
            <Spunta label="Aggiungi una scatola di scorta dello stesso lotto" checked={scorta} onChange={setScorta} />
          </fieldset>
          <fieldset className="calc-set">
            <legend>Colla e prezzo</legend>
            <div className="calc-cols">
              <Campo label="Colla" unit="kg/mq" value={colla} onChange={setColla} hint="Scheda tecnica, di solito 3–5" />
              <Campo label="Sacco" unit="kg" value={sacco} onChange={setSacco} />
              <Campo label="Prezzo piastrella (facoltativo)" unit="€/mq" value={prezzo} onChange={setPrezzo} />
            </div>
          </fieldset>
        </>
      }
      results={
        <Risultati nota="Lo sfrido dipende dalla posa e dalla forma dell'ambiente; per i grandi formati chiedi al fornitore lo schema di taglio.">
          <Riga k="Superficie netta" v={`${fmt(superficie)} mq`} />
          <Riga k="Con lo sfrido" v={`${fmt(r.mqConSfrido)} mq`} />
          <Riga k="Scatole da comprare" v={String(r.scatole)} forte />
          <Riga k="Mq acquistati" v={`${fmt(r.mqAcquistati)} mq`} />
          {r.collaKg > 0 ? <Riga k="Colla" v={`${fmt(r.collaKg, 1)} kg · ${r.sacchiColla} sacchi`} /> : null}
          {r.costoMateriale > 0 ? <Riga k="Costo piastrelle (IVA esclusa)" v={fmtEuro(r.costoMateriale)} forte /> : null}
        </Risultati>
      }
    />
  );
}

// ─── IVA ────────────────────────────────────────────────────────────────────

const TIPI: ReadonlyArray<{ value: TipoIntervento; label: string }> = [
  { value: "manutenzione", label: "Manutenzione ordinaria o straordinaria di un'abitazione (10% + beni significativi)" },
  { value: "ristrutturazione", label: "Restauro, risanamento o ristrutturazione edilizia (10% su tutto)" },
  { value: "primaCasa", label: "Costruzione della prima casa non di lusso (4%)" },
  { value: "barriere", label: "Abbattimento delle barriere architettoniche (4%)" },
  { value: "nonAbitativo", label: "Immobile non abitativo: negozio, ufficio, capannone (22%)" },
  { value: "reverseCharge", label: "Subappalto edile per un'altra impresa (reverse charge)" },
  { value: "forfettario", label: "Sono in regime forfettario (senza IVA)" },
];

function CalcoloIva() {
  const [tipo, setTipo] = useState<TipoIntervento>("manutenzione");
  const [imponibile, setImponibile] = useState("10000");
  const [beni, setBeni] = useState("6000");
  const r = calcolaIva({ tipo, imponibile: num(imponibile), beniSignificativi: num(beni) });

  return (
    <Layout
      form={
        <fieldset className="calc-set">
          <legend>Intervento</legend>
          <Scelta<TipoIntervento> label="Tipo di intervento" value={tipo} onChange={setTipo} options={TIPI} />
          <Campo label="Imponibile totale (IVA esclusa)" unit="€" value={imponibile} onChange={setImponibile} />
          {tipo === "manutenzione" ? (
            <Campo label="Di cui beni significativi" unit="€" value={beni} onChange={setBeni} hint="Infissi, caldaie, condizionatori, sanitari e rubinetteria, videocitofoni, ascensori, impianti di sicurezza" />
          ) : null}
        </fieldset>
      }
      results={
        <Risultati
          nota={
            tipo === "manutenzione" && r.eccedenzaBeni > 0
              ? "In fattura va indicato separatamente il valore dei beni significativi (L. 205/2017, art. 1, c. 19): conviene farlo già nel preventivo."
              : r.dicitura
                ? `Dicitura in fattura: «${r.dicitura}».`
                : "Calcolo indicativo sulle regole generali: la qualificazione dell'intervento va verificata caso per caso."
          }
        >
          <Riga k="Imponibile" v={fmtEuro(num(imponibile))} />
          {r.quote.map((q) => (
            <Riga key={q.aliquota} k={`IVA ${q.aliquota}% su ${fmtEuro(q.base)}`} v={fmtEuro(q.iva)} />
          ))}
          {r.quote.length === 0 ? <Riga k="IVA" v="non applicata" /> : null}
          <Riga k="IVA totale" v={fmtEuro(r.iva)} />
          <Riga k={tipo === "reverseCharge" ? "Totale fattura (IVA a carico del committente)" : "Totale da pagare"} v={fmtEuro(r.totale)} forte />
        </Risultati>
      }
    />
  );
}

// ─── Ricarico ───────────────────────────────────────────────────────────────

function CalcoloRicarico() {
  const [costo, setCosto] = useState("100");
  const [modo, setModo] = useState<ModoPrezzo>("ricarico");
  const [valore, setValore] = useState("25");
  const r = calcolaRicarico({ costo: num(costo), modo, valore: num(valore) });

  const cambiaModo = (m: ModoPrezzo) => {
    setModo(m);
    // tiene un esempio sensato quando si cambia cosa si conosce
    if (m === "prezzo") setValore(String(r.prezzo || "").replace(".", ","));
    else if (m === "margine") setValore(String(r.margine || "").replace(".", ","));
    else setValore(String(r.ricarico || "").replace(".", ","));
  };

  return (
    <Layout
      form={
        <fieldset className="calc-set">
          <legend>Costo e obiettivo</legend>
          <Campo label="Costo (materiale o lavorazione, IVA esclusa)" unit="€" value={costo} onChange={setCosto} />
          <Scelta<ModoPrezzo>
            label="Cosa conosci"
            value={modo}
            onChange={cambiaModo}
            options={[
              { value: "ricarico", label: "Il ricarico che applico" },
              { value: "margine", label: "Il margine che voglio ottenere" },
              { value: "prezzo", label: "Il prezzo a cui vendo" },
            ]}
          />
          <Campo label={modo === "ricarico" ? "Ricarico" : modo === "margine" ? "Margine desiderato" : "Prezzo di vendita"} unit={modo === "prezzo" ? "€" : "%"} value={valore} onChange={setValore} />
        </fieldset>
      }
      results={
        <Risultati nota={r.valido ? "Ricarico e margine si calcolano sempre senza IVA." : "Un margine del 100% o più non è possibile: il prezzo dovrebbe essere infinito."}>
          <Riga k="Prezzo di vendita" v={r.valido ? fmtEuro(r.prezzo) : "—"} forte />
          <Riga k="Utile" v={r.valido ? fmtEuro(r.utile) : "—"} />
          <Riga k="Ricarico sul costo" v={r.valido ? `${fmt(r.ricarico, 1)}%` : "—"} />
          <Riga k="Margine sul prezzo" v={r.valido ? `${fmt(r.margine, 1)}%` : "—"} forte />
        </Risultati>
      }
    />
  );
}

// ─── Massetto ───────────────────────────────────────────────────────────────

function CalcoloMassetto() {
  const [mq, setMq] = useState("70");
  const [spessore, setSpessore] = useState("5");
  const [consumo, setConsumo] = useState("20");
  const [sacco, setSacco] = useState("25");
  const [prezzo, setPrezzo] = useState("");
  const r = calcolaMassetto({ mq: num(mq), spessoreCm: num(spessore), consumo: num(consumo), sacco: num(sacco), prezzoMq: num(prezzo) });

  return (
    <Layout
      form={
        <fieldset className="calc-set">
          <legend>Massetto</legend>
          <div className="calc-cols">
            <Campo label="Superficie" unit="mq" value={mq} onChange={setMq} />
            <Campo label="Spessore" unit="cm" value={spessore} onChange={setSpessore} />
            <Campo label="Consumo del prodotto" unit="kg/mq·cm" value={consumo} onChange={setConsumo} hint="Scheda tecnica: circa 18–20 per i sabbia-cemento, molto meno per gli alleggeriti" />
            <Campo label="Sacco" unit="kg" value={sacco} onChange={setSacco} />
            <Campo label="Prezzo posato (facoltativo)" unit="€/mq" value={prezzo} onChange={setPrezzo} />
          </div>
        </fieldset>
      }
      results={
        <Risultati nota={`Un sabbia-cemento tradizionale di ${fmt(num(spessore), 0)} cm richiede indicativamente ${r.settimaneAsciugatura} settimane di asciugatura prima di pavimenti sensibili all'umidità; misura l'umidità residua prima del parquet.`}>
          <Riga k="Volume" v={`${fmt(r.volumeM3)} m³`} />
          <Riga k="Prodotto" v={`${fmt(r.kg, 0)} kg`} />
          <Riga k="Sacchi da ordinare" v={String(r.sacchi)} forte />
          {r.importo > 0 ? <Riga k="Importo posato (IVA esclusa)" v={fmtEuro(r.importo)} forte /> : null}
        </Risultati>
      }
    />
  );
}

export const CALCOLATORI: Record<StrumentoSlug, () => ReactNode> = {
  "calcolo-pittura-pareti": CalcoloPittura,
  "calcolo-piastrelle": CalcoloPiastrelle,
  "calcolo-iva-lavori-edili": CalcoloIva,
  "calcolo-ricarico-margine": CalcoloRicarico,
  "calcolo-massetto": CalcoloMassetto,
};
