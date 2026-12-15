# Prezzari ufficiali delle opere pubbliche — censimento delle fonti (PREZZARIO-0)

**Riga 72 di `PIANO-AZIONE.md`** · piano: `docs/AUTORITA-NAZIONALE-PLAN.md` §3 · ricerca del **2026-12-13**.

A cosa serve: decidere, prima di importare un solo numero (PREZZARIO-1, riga 73), **quale edizione vale oggi in ogni territorio, con quale atto, in che formato e se possiamo ripubblicarne i valori**.

## Come leggere la colonna "Verifica"

- **U** = atto o pagina **ufficiale** dell'ente (sito della Regione o Provincia, bollettino ufficiale, portale open data dell'ente).
- **S** = solo fonti **secondarie** concordi (ANCE territoriali, editori tecnici, rivenditori di software). Il dato è probabilmente giusto ma **va aperto l'atto ufficiale** prima dell'import.
- **?** = fonti in disaccordo o dato non trovato.

Regola per PREZZARIO-1: **nessun valore entra nel repo da una riga che non sia U** su anno, atto e licenza.

---

## 1. Edizione in vigore oggi, territorio per territorio (21 enti)

| # | Ente | Edizione in vigore | Atto di approvazione | Validità / note | Verifica |
|---|---|---|---|---|---|
| 1 | Piemonte | **2026** | DGR n. 12-2656 del 09/06/2026 (BU n. 23 S.O. n. 2 dell'11/06/2026) | errata corrige D.D. n. 1433 del 23/07/2026; piattaforma `prezzario.regione.piemonte.it/2026` | U |
| 2 | Valle d'Aosta | **2026** | DGR n. 643 del 05/06/2026 | 2025: DGR n. 727 del 16/06/2025 | S |
| 3 | Lombardia | **2026** | DGR n. XII/6071 del 27/04/2026 (BURL n. 19 del 04/05/2026) | piattaforma `prezzario.regione.lombardia.it`; redatto con Politecnico di Milano | S (atto), U (formati) |
| 4 | Prov. aut. Trento | **2026** | Delib. G.P. n. 2030 del 19/12/2025 (Suppl. n. 3 BUR TAA del 05/01/2026) | "Elenco prezzi provinciale"; coefficienti di rivalutazione | S |
| 5 | Prov. aut. Bolzano | **2026** | Delib. G.P. n. 511 del 26/06/2026 (indicata da un rivenditore) | "Elenco prezzi informativi / Richtpreisverzeichnis", opere edili e non edili | ? |
| 6 | Veneto | **2026** | DGR n. 486 del 09/06/2026 (BUR n. 75 del 12/06/2026) | in vigore dal 01/07/2026 | U |
| 7 | Friuli Venezia Giulia | **2026** (agg. 2026/1) | DGR n. 728 del 22/05/2026 | in vigore dal 01/07/2026; agg. con decreto n. 35294 del 30/06/2026 | U |
| 8 | Liguria | **2026** | delibera di Giunta: **numero non trovato** | "Prezzario opere edili ed impiantistiche", aggiornamento all'11/02/2026; scaricabile da appaltiliguria | ? |
| 9 | Emilia-Romagna | **2026** | DGR n. 2231 del 22/12/2025 | valido fino al 31/12/2026; correzione errori materiali BUR n. 140 del 04/06/2026 | U |
| 10 | Toscana | **2026**, in **10 sezioni provinciali** | DGR n. 1676 del 15/12/2025 | dal 01/01/2026 al 31/12/2026, uso transitorio fino al 30/06/2027 | U |
| 11 | Umbria | **2025** (nessuna edizione 2026) | approvato con DGR n. 190 del 04/03/2026 (BUR n. 44 del 10/09/2025 per la prima pubblicazione) | correzione D.D. n. 8793 del 03/09/2026; regola di aggiornamento bimestrale (DGR 1397/2023) | U |
| 12 | Marche | **2026** | DGR n. 833 del 29/06/2026 (BUR n. 63 del 06/07/2026) | | S |
| 13 | Lazio | **2023** (nessuna edizione più recente trovata) | DGR n. 101 del 14/04/2023 | proroga oltre il 2024 da verificare; revisione affidata, da chiudere entro il 31/12/2026 (atto G16361 del 20/11/2026) | U (stato), ? (proroga) |
| 14 | Abruzzo | **2026** | DGR n. 434 del 22/07/2026 (BURAT ord. n. 31 del 05/08/2026) | volumi separati: opere edili, manodopera e noli, impianti elettrici, impianti tecnologici | U |
| 15 | Molise | **2026** | DGR n. 14 del 28/01/2026 (BURM n. 4 del 31/01/2026) | fino al 31/12/2026, transitorio al 30/06/2027; refusi corretti a maggio 2026 | S |
| 16 | Campania | **2026** | DGR n. 14 del 29/01/2026 (BURC n. 6 del 02/02/2026) | portale `prezzario.regione.campania.it`; FAQ ufficiali del 30/06/2026 | S |
| 17 | Puglia | **2026** | DGR n. 774 del 16/06/2026 (LLP/DEL/2026/00009 è il codice interno della stessa proposta) | dataset ufficiale su `dati.puglia.it` | U |
| 18 | Basilicata | **2026** | DGR n. 387 del 30/06/2026 (BUR n. 31 del 01/07/2026); agg. DGR n. 494 del 12/08/2026 | "Tariffa unificata di riferimento"; fino al 31/12/2026 | S |
| 19 | Calabria | **2025, prorogato** | DGR n. 219 del 21/05/2025; proroga DGR n. 347 del 25/06/2026 (BURC n. 142 dell'08/07/2026) | valido fino al 30/09/2026 "e comunque fino all'approvazione del nuovo"; il 2026 è in redazione | U (2025), S (proroga) |
| 20 | Sicilia | **2024, prorogato** | D.A. n. 2/Gab del 17/01/2024 (GURS n. 6 del 02/02/2024), rettifiche D.A. n. 44/Gab del 03/07/2024 | proroga al 31/12/2026 con D.A. n. 3/Gab del 06/03/2026; il 2027 è in preparazione | U |
| 21 | Sardegna | **2026** | Delib. G.R. n. 32/68 del 24/06/2026 | redatto dall'Osservatorio regionale dei contratti pubblici; nota metodologica ufficiale | U |

**In sintesi:**
- 17 enti hanno l'edizione 2026;
- **Umbria e Calabria** sono ancora al 2025;
- **Sicilia** al 2024, prorogato;
- **Lazio** al 2023.

Per le pagine regionali di PREZZARIO-2 questo va **scritto in chiaro** ("in Sicilia vale ancora il prezzario 2024"). Non si confronta un prezzo 2023 con uno 2026 senza dirlo.

**Toscana conta 10 volte.** Ogni provincia ha la sua sezione, con prezzi diversi. Per le pagine si usa un valore regionale dichiarato (per esempio la provincia di Firenze) oppure la forbice tra le 10 province. Si decide in PREZZARIO-1.

---

## 2. Formati e licenze (decisivo per cosa possiamo ripubblicare)

| Ente | Formati trovati | Licenza trovata | Ripubblicare i valori? | Verifica |
|---|---|---|---|---|
| Puglia | XML, RDF, XLSX, CSV su `dati.puglia.it` | **CC BY 4.0** (metadati del dataset) | **Sì**, citando la fonte | U |
| Umbria | XLSX, ZIP su `dati.regione.umbria.it` | **CC BY 4.0** (metadati del dataset) | **Sì**, citando la fonte | U |
| Toscana | XLS, PDF, XML, CSV, "open data senza registrazione" (anche su `dati.toscana.it`) | **CC BY 4.0** (metadati del dataset `prezzario-lavori-2026`) | **Sì**, citando la fonte | U |
| Veneto | ODS, XML, PDF | riuso "non per fini commerciali" | **No**: solo link | U |
| Lombardia | PDF, XLS, HTML, XML | **condizioni della piattaforma restrittive**: dati di proprietà della Regione, nessun uso senza consenso scritto, da mostrare senza modifiche (testo per gli "Aderenti") | **No, finché non c'è un consenso scritto o una licenza aperta.** Fino ad allora: link al file ufficiale, senza valori | S |
| Friuli Venezia Giulia | PDF, Excel, consultazione web per voce | "liberamente utilizzabile dal pubblico" (pagina regionale) | probabile sì, da confermare | U |
| Piemonte | piattaforma web, PDF, Excel | non trovata | da verificare | U (formati) |
| Emilia-Romagna | PDF, Excel | non trovata | da verificare | U (formati) |
| Trento | PDF, ODS (e DCF per software) | dati aperti solo per l'edizione 2018 | non per l'edizione in vigore | U |
| Sicilia | PDF | **CC BY 4.0** | **Sì**, ma va estratto dal PDF | U |
| Campania | dati aperti solo 2023–2024 | non trovata per il 2026 | da verificare | U |
| Bolzano | dati aperti solo 2009–2017 | CC0 su quelle edizioni | non per l'edizione in vigore | U |
| Altri (VdA, Liguria, Marche, Lazio, Abruzzo, Molise, Basilicata, Calabria, Sardegna) | quasi sempre PDF; alcuni anche XLS o portale web | non trovata | da verificare | — |

**Cosa vale in generale:**
- **Il Codice dei contratti** (D.Lgs. 36/2023, art. 41 c. 13 e Allegato I.14) chiede che i prezzari siano pubblicati **gratuitamente e in formato aperto**.
- **Il Codice dell'amministrazione digitale** (art. 52 c. 2) dice che i dati che una pubblica amministrazione pubblica **senza una licenza espressa** si intendono rilasciati come **dati aperti**, riusabili anche a fini commerciali.

È la base per ripubblicare i valori dove la licenza manca. **Il caso Lombardia (condizioni restrittive esplicite) va fatto leggere a un legale**: per ora la regione resta solo con il link.

---

## 3. Spese generali e utile d'impresa

**Cornice nazionale** (Allegato I.14 del Codice dei contratti):
- spese generali tra il **13 e il 17 %** del costo;
- utile d'impresa del **10 %**.

Il prezzo di una voce è quindi in genere `costo × (1 + spese generali) × 1,10`.

Cosa abbiamo trovato per ogni regione. Sono tutte **fonti secondarie (S)**: il valore si legge nella nota metodologica di ogni prezzario in PREZZARIO-1.

| Ente | Spese generali | Utile | Note |
|---|---|---|---|
| Piemonte | 16 % (13–17 % su scelta motivata del progettista) | 10 % | totale +27,60 % |
| Lombardia | 15 % (16–17 % per cantieri complessi) | 10 % | |
| Emilia-Romagna | 16 % | 10 % | |
| Toscana | 16 % | 10 % | verificato sui prezzi; ponteggi senza utile |
| Puglia | 15 % | 10 % | verificato sui prezzi; ponteggi senza utile |
| Veneto | 15 % | 10 % | |
| Abruzzo | 15 % | 10 % | confermati rispetto al 2025 |
| Basilicata | 15 % | 10 % | utile calcolato anche sulle spese generali |
| Campania | 17 % su tutti gli articoli | 10 % | dalle FAQ regionali del 30/06/2026 |
| Altri 12 enti | da leggere nella nota metodologica | — | |

**Per le pagine:** ogni prezzo va mostrato **con** spese generali e utile, come lo pubblica la regione, e la pagina dice quali percentuali contiene. Differenze di 1–2 punti tra regioni spiegano già una parte delle differenze di prezzo. Le voci della sicurezza in alcune regioni hanno solo le spese generali, senza utile: in PREZZARIO-1 si escludono dal confronto.

---

## 4. Cosa ne segue per PREZZARIO-1 (riga 73)

1. **Si parte da 4 regioni** con formato leggibile e riuso chiaro o probabile:
   - Puglia e Umbria (CC BY 4.0);
   - Toscana e Veneto (open data, licenza da confermare sul dataset).

   Poi si allarga una regione alla volta, man mano che le licenze sono confermate.
2. **Lombardia:** solo link all'edizione ufficiale finché la Regione non dà un consenso scritto. Si può scriverle (richiesta da fare dal titolare, D21).
3. **Liguria, Bolzano, Puglia (numero dell'atto):** aprire l'atto ufficiale prima dell'import; oggi le fonti non bastano.
4. **Lazio, Sicilia, Calabria, Umbria:** edizioni vecchie. Le pagine mostrano l'anno ben visibile e il confronto nazionale le segnala ("prezzario 2023").
5. **Prima dell'import ogni riga S va portata a U**: si apre la delibera e si annota il link diretto.
6. **Aggiornamento:** le regioni pubblicano tra dicembre e agosto.
   - Prima del lancio va fatto un controllo di questa tabella.
   - Poi ogni anno: è anche la notizia "prezzi 2027 contro 2026" del piano.

## 4-bis. Cosa è stato importato (PREZZARIO-1, 2026-12-14)

- **Importate:** Toscana 2027 (dal 2026-12-15, al posto della 2026, che resta per il confronto) e Puglia 2026. La verifica sulle licenze ha cambiato le regioni di partenza del §4: il Veneto esce (vieta l'uso commerciale).
- **In attesa:** Umbria e Sicilia hanno una licenza aperta, ma i loro server non rispondono dalla rete usata per l'import. Basta scaricare i file da un'altra rete.
- **Toscana 2027:** DGR n. 1500 del 30/11/2026, CC BY, spese generali 16% e utile 10% confermati nella nota metodologica. I testi sono quelli del 2026 con punteggiatura e refusi corretti, confrontati parola per parola. Cambia il capitolo elettrico: i codici `07.I05` non ci sono più (ora `07.G01` e `07.H02`). Nei ponteggi costo e utile sono vuoti: il costo si ricava da prezzo meno spese generali.
- **A ogni nuova edizione** vanno ricontrollate anche le voci segnate come assenti: nel 2027 la Toscana ha aggiunto i tramezzi in calcestruzzo cellulare.
- **File per l'import:** `<cartella>/toscana-2027/`, `<cartella>/toscana-2026/` e `<cartella>/puglia/puglia26.xlsx`.
- **Valore mostrato per la Toscana:** la forbice tra le 10 province. Nel repo ci sono anche i singoli valori provinciali.
- **Per aggiungere una regione:** fonte in `fonti.ts`, codici in `corrispondenze.ts` letti voce per voce, lettore del file in `scripts/importa-prezzari.ts`.

## 5. Fonti principali consultate

- Piemonte: regione.piemonte.it, pagina "Prezzario Regione Piemonte – delibere di approvazione"; D.D. 1433/2026 sul BU.
- Lombardia: regione.lombardia.it, pagina "Prezzario regionale dei lavori pubblici"; condizioni della piattaforma e015.regione.lombardia.it ("download policy").
- Veneto: regione.veneto.it/web/lavori-pubblici/prezzario-regionale.
- Friuli Venezia Giulia: regione.fvg.it, pagina "prezzario 2026".
- Emilia-Romagna: bur.regione.emilia-romagna.it (BUR n. 140 del 04/06/2026); ANCE Emilia-Romagna.
- Toscana: regione.toscana.it/-/prezzario-dei-lavori-2026-della-toscana; dati.toscana.it.
- Umbria: regione.umbria.it (D.D. 618/2026, 7227/2026, 8793/2026); dati.regione.umbria.it.
- Lazio: regione.lazio.it, pagina "tariffa prezzi lavori pubblici"; atto G16361 del 20/11/2026.
- Abruzzo: bura.regione.abruzzo.it (DGR 434/2026 e allegati, BURAT n. 31 del 05/08/2026).
- Puglia: dati.puglia.it (dataset "Prezzario Regione Puglia 2026").
- Calabria: regione.calabria.it (DGR 219/2025); BibLus (proroga DGR 347/2026).
- Sicilia: regione.sicilia.it (avvisi di proroga, D.A. 3/Gab del 06/03/2026).
- Sardegna: cmsras.regione.sardegna.it (nota metodologica allegata alla Delib. 32/68).
- Secondarie: ANCE territoriali (Piemonte, Veneto, Marche, Toscana, Emilia-Romagna, Sicilia), BibLus/ACCA, legislazionetecnica.it, TeamSystem (catalogo prezzari), testo-unico-sicurezza.com, cantierihub.com.
