# PrevAI — Piano autorità e copertura nazionale

**Creato:** 2026-12-09 · **Stato:** piano, nessuna fase ancora eseguita · righe **70–81** di `PIANO-AZIONE.md`, decisioni **D21–D26**.

Obiettivo del titolare: sfruttare la crescita delle impressioni per (1) diventare nazionali, non lombardi, e (2) diventare **la fonte che gli altri citano** — un archivio di riferimento che porta link spontanei, non solo altri articoli.

---

## 1. Da dove partiamo (dati reali, 9/12/2026)

**Search Console, ultimi 28 giorni** (10/11–7/12): 409 clic, 51.300 impressioni, CTR 0,8%, posizione media 15,9.

| Dove nascono le impressioni (righe pagina di GSC) | Impressioni | Clic |
|---|---|---|
| Blog (137 URL) | 46.112 | 335 |
| Pagine città × mestiere (182 URL con impressioni su 595) | 2.147 | **6** |
| `/preventivi/modello-word/` | 1.356 | 27 |
| `/strumenti/` (7 URL, live dal 4/12) | 238 | 3 |

Sulle prime 1.000 query:
- **Query di costo** ("quanto costa…", "prezzo…", "costi…"): 376 query, 5.791 impressioni, **6 clic**, posizione media ponderata **38**. Google ci mostra già in tutta Italia per queste ricerche, ma in quarta o quinta pagina.
- **Query modello / fac simile / word / pdf**: 92 query, 1.400 impressioni, 31 clic, posizione 21. È il segmento che converte meglio.
- **Query con un nome di città**: 1.402 impressioni, quasi tutte **Lombardia** (Varese, Monza, Milano). Fuori dalla Lombardia praticamente zero.
- Esempi di testa: "preventivo ristrutturazione casa" 428 impressioni in posizione 54; "preventivo ristrutturazione appartamento" 315 in posizione 54; "costo impianto elettrico" 163 in posizione 54.

**Autorità del dominio (Ahrefs DR, strumento gratuito, 9/12/2026):**

| Dominio | DR |
|---|---|
| **prevai.it** | **7** |
| preventivi.it | 21 |
| habitissimo.it | 53 |
| instapro.it | 53 |
| fattureincloud.it | 72 |
| prontopro.it | 73 |

Il piano Ahrefs collegato non dà l'elenco dei domini che ci linkano ("Insufficient plan"): la base di partenza dei backlink si prende dal report **Link** di Search Console (fase SEO-BASE-1).

**Copertura geografica attuale:** 35 città, di cui **12 in Lombardia**; 15 regioni su 20 con almeno una città, spesso una sola.

### Diagnosi

1. **Non mancano contenuti, manca autorità.** Google ci prova già a livello nazionale (5.800 impressioni sulle query di costo) ma ci tiene in posizione 35–55. Con DR 7 contro 53–73 dei concorrenti, altri articoli dello stesso tipo non spostano quelle posizioni: servono link da siti terzi.
2. **Altre pagine città × mestiere sono la mossa sbagliata.** 595 pagine hanno portato 6 clic in 28 giorni. Moltiplicarle per altre città darebbe altre pagine simili, poco linkabili e a rischio "contenuto scarso". L'espansione nazionale si fa **con dati che cambiano davvero da regione a regione** (§3).
3. **La gente cita i dati e gli strumenti, non gli articoli.** Giornalisti, geometri, blog di colorifici e forum linkano chi ha **un numero con fonte**, **un modulo da scaricare** o **un calcolatore**. Oggi abbiamo il secondo (9 modelli Word) e il terzo (5 calcolatori), in piccolo. Il primo non l'abbiamo.

---

## 2. La strategia in una frase

Costruire **tre archivi pubblici che nessun altro ha in quella forma** — i prezzi ufficiali di tutte le regioni messi a confronto, la biblioteca dei moduli dell'artigiano e i calcolatori da incorporare — renderli **facili da citare** (fonte, licenza, riga di citazione già pronta, codice da incorporare) e **portarli** davanti a chi scrive di casa e lavori, regione per regione.

Le altre leve vengono dopo: pagine regionali, widget, PR, presenza sulle piattaforme.

---

## 3. Pilastro 1 — "Prezzi ufficiali dei lavori, regione per regione" (l'archivio di riferimento)

### Perché funziona
- Ogni Regione (più le province autonome e, in Toscana, ogni provincia) pubblica ogni anno il **prezzario delle opere pubbliche**. Il D.Lgs. 36/2023, Allegato I.14, chiede che sia disponibile **in formato aperto**. Per il 2026: Lombardia in PDF, XLS, HTML e XML (DGR XII/6071 del 27/4/2026); Veneto in .ods e .xml (DGR 486 del 9/6/2026); Toscana in open data senza registrazione, divisa per provincia; Piemonte (DGR 12-2656 del 9/6/2026) e Friuli Venezia Giulia in PDF ed Excel.
- **Nessuno li mette a confronto.** Ogni regione li pubblica sul proprio sito con codici diversi; gli aggregatori commerciali (es. TeamSystem) li elencano uno per uno per vendere software di computo. Non esiste una pagina che risponda in modo semplice a "quanto costa al mq l'intonaco in Puglia rispetto alla Lombardia, secondo i prezzari ufficiali".
- È **dato vero, con fonte pubblica e delibera**: rispetta la regola del titolare (niente indici inventati — il vecchio "Osservatorio" fu tolto per questo).
- **Si rinnova ogni anno.** Quando le regioni pubblicano il nuovo prezzario (primavera–estate) c'è una notizia nuova da dare: "i prezzi 2027 contro il 2026, regione per regione".

### Cosa si costruisce
- `/prezzi/` — indice: le ~150 lavorazioni più cercate (scelte dalle query GSC di costo e dalle ricerche per parola chiave), divise per categoria (demolizioni, murature, intonaci, pitture, pavimenti, impianti elettrici, idraulici, coperture, cappotto, serramenti…).
- `/prezzi/<lavorazione>/` — per ogni lavorazione: tabella con il prezzo di ogni regione (unità di misura, anno, codice voce originale, link alla delibera e al file), mappa dell'Italia colorata, media nazionale e differenze. Dove una regione non ha quella voce, la pagina scrive "voce non presente nel prezzario", senza stime.
- `/prezzi/regione/<regione>/` — 21 pagine (20 regioni; Trentino-Alto Adige con Trento e Bolzano separati): le voci principali di quella regione, la delibera, la validità, il confronto con la media nazionale.
- **Spiegazione onesta in ogni pagina:** sono prezzi per **lavori pubblici**, comprendono spese generali e utile d'impresa (le percentuali si verificano regione per regione in PREZZARIO-0) e non sono il prezzo che un privato pagherà per forza. Da qui il collegamento a PrevAI: "fai il tuo preventivo partendo da questi prezzi".
- **Strumenti per farsi citare:**
  - riquadro "Cita questo dato" con la riga pronta ("Fonte: Prezzario Regione X 2026, elaborazione PrevAI — prevai.it/prezzi/…");
  - **CSV scaricabile** di ogni tabella, con licenza **CC BY 4.0** (decisione D21: chi riusa deve linkare);
  - **codice da incorporare** (tabella o mappa) per blog e giornali, con un link testuale normale sotto l'iframe, perché i link dentro un iframe non contano;
  - markup **schema.org `Dataset`**, così l'archivio entra in Google Dataset Search, oltre a `Table`/`FAQ` dove servono.

### Il rischio principale e come si gestisce
Le voci non si corrispondono uno a uno tra regioni (descrizioni e codici diversi). Quindi **non si mappano tutte le 20.000+ voci**: si parte dalle ~150 lavorazioni scelte. Per ognuna si salva quale voce di ogni prezzario corrisponde, con descrizione originale e codice, scelta in modo semi-automatico e **confermata a mano**. Ogni corrispondenza incerta resta fuori finché non è confermata.

Licenze: si verifica regione per regione in PREZZARIO-0 (le prime ricerche non riportano la licenza esplicita). Dove la licenza manca o vieta il riuso, la regione appare con il link al file ufficiale e senza i valori.

---

## 4. Pilastro 2 — Biblioteca dei moduli dell'artigiano

Le query "modello / fac simile" sono il segmento che converte (31 clic su ~70 non di marca in 28 giorni, CTR molto più alto del resto). Oggi ci sono 9 modelli Word.

**Obiettivo: ~60 documenti** in `/modelli/`, ognuno in Word + Excel (dove ha senso) + PDF, senza registrazione, con "compilalo online con PrevAI":
- preventivo per **ognuno dei 17 mestieri** (ne mancano 8);
- documenti di cantiere: contratto d'appalto per lavori privati, ordine/conferma lavori, verbale di consegna e di fine lavori, stato avanzamento lavori (SAL), variante in corso d'opera, verbale di sopralluogo;
- pagamenti: ricevuta d'acconto, sollecito, diffida ad adempiere, piano di rateizzazione, checklist bonifico parlante;
- obblighi: schema della dichiarazione di conformità DM 37/08 con le sue istruzioni (con link al modello ministeriale), informativa privacy per i clienti, liberatoria foto di cantiere, schema di POS da completare.

Ogni modulo: anteprima leggibile in pagina (non solo il file), "quando serve" in 5 righe, campi spiegati, errori frequenti. Licenza d'uso libera con attribuzione: associazioni, scuole edili e commercialisti possono ridistribuirli linkando la fonte.

I moduli non dipendono dal luogo: **sono nazionali per natura**.

---

## 5. Pilastro 3 — Calcolatori da incorporare

Da 5 a **15 calcolatori** in `/strumenti/`, ognuno con **"Inseriscilo sul tuo sito"**: un frammento HTML con l'iframe e, **fuori dall'iframe**, un link testuale normale a PrevAI.

Candidati (si sceglie con i dati di ricerca in STRUMENTI-2): costo orario reale dell'artigiano, quantità cartongesso, metri cubi di calcestruzzo, quantità di malta e mattoni, autoconsumo e ritenuta sul bonifico, punti luce e costo dell'impianto elettrico, pittura esterna e ponteggio, detrazioni sui lavori di casa per l'anno in corso (**solo con norme verificate sulla legge di bilancio vigente**, con data di aggiornamento visibile).

A chi interessa incorporarli: rivenditori edili, colorifici, blog di geometri e di commercialisti, siti delle associazioni. È il canale di link più scalabile dopo i dati.

---

## 6. Pilastro 4 — Copertura nazionale fatta con i dati (non con pagine clone)

1. **20 pagine regionali + pagine provinciali** costruite sui dati del Pilastro 1 (prezzi della regione), sui fatti verificati già usati per le città (zona climatica, sismica, neve) e sui link agli uffici e agli sportelli regionali. Le province si aggiungono solo se hanno dati propri: per esempio la Toscana ha un prezzario per provincia, e ogni capoluogo ha zona climatica e gradi giorno.
2. **Riequilibrio delle città**: almeno il capoluogo di regione per tutte le 20 regioni (oggi ne mancano diverse), con la stessa regola di verifica di `project-prevai-seo-citta`.
3. **Nuove coppie città × mestiere solo dove c'è domanda**: la coppia si crea solo se GSC mostra già impressioni per quella città e quel mestiere, o se la ricerca per parola chiave dà un volume minimo (soglia in GEO-2). Niente generazione in blocco.
4. **Revisione delle 595 pagine esistenti** a marzo 2027: quelle senza impressioni dopo 5 mesi si uniscono all'hub del mestiere o si escludono dall'indice, decidendo caso per caso (non si cancellano in blocco).

---

## 7. Pilastro 5 — Farsi citare: PR con i dati, regione per regione

Un solo set di dati produce **21 storie**: una nazionale e una per ogni regione, ciascuna con i numeri di quella regione. È così che si arriva sui quotidiani locali di tutta Italia senza inventare niente.

- **Primo rapporto (PR-1):** "Quanto costa ristrutturare casa secondo i prezzari ufficiali 2026: le 20 regioni a confronto" — 10 lavorazioni simbolo (bagno, impianto elettrico, tinteggiatura, cappotto, pavimento…), regione più cara e meno cara, differenze in percentuale. Pagina pubblica con metodo, fonti, CSV e grafici da incorporare.
- **Comunicato** nazionale + 20 versioni regionali (Claude le scrive; le invia il titolare o con la sua approvazione esplicita per ogni invio).
- **Elenco contatti** (~120): stampa nazionale casa ed economia (es. Il Sole 24 Ore Casa e Edilizia e Territorio, Corriere Economia, QuiFinanza, Money.it, Idealista News); stampa di settore (Edilportale, Ingenio, Teknoring, Infobuildenergia, BibLus-net di ACCA, LavoriPubblici.it); un quotidiano o sito locale per ogni regione.
- **Calendario fisso:** gennaio (cosa cambia per i lavori di casa nell'anno nuovo, solo con norme verificate), primavera–estate (nuovi prezzari: "2027 contro 2026"), settembre (rientro e preventivi d'autunno).
- **Dati della piattaforma PrevAI** (valori medi dei preventivi per mestiere o regione): **solo** quando ogni cella ha almeno 30 preventivi reali, anonimi e aggregati, con il campione dichiarato. Prima di allora non si pubblicano. (Il volume attuale non è stato verificato in questa sessione: la lettura del database di produzione è stata negata dal classificatore dei permessi. Si controlla all'inizio di PR-1.)
- **Sondaggio agli artigiani** (facoltativo, D24): domande brevi alla lista email e tramite le associazioni, con il campione dichiarato. Dà numeri che nessun altro ha (tempi di pagamento, tariffe orarie, uso dell'IA).

---

## 8. Pilastro 6 — Esserci ovunque (presenza e marchio)

Riguarda le schede, le piattaforme e la coerenza del marchio, non la quantità di pubblicazioni.

| Azione | Chi | Note |
|---|---|---|
| Schede su Capterra Italia / GetApp / Software Advice (stesso gruppo), G2, AlternativeTo, Trustpilot | **titolare** crea gli account; Claude scrive testi, screenshot e categorie | categorie Capterra pertinenti trovate: "Stima dei costi di costruzione", "Preventivi per ristrutturazioni", "Gestione delle offerte edili", "Software per l'edilizia" |
| Recensioni dei clienti reali su quelle schede | email dalla piattaforma campagne EMAIL-2, solo agli utenti attivi | mai recensioni pagate o scritte da noi |
| Canale YouTube con i 3 video dell'aiuto + una serie "quanto costa X nel 2026" fatta dai dati del Pilastro 1 | titolare per gli account; i video si possono produrre con lo strumento di registrazione di POCKET-7 | |
| Pagine LinkedIn, Instagram e TikTok con brevi video sui prezzi, una regione alla volta | titolare (account); Claude prepara i contenuti | |
| Risposte utili su forum e gruppi di settore (PLC Forum, gruppi Facebook di artigiani, Reddit r/italy e r/ItaliaPersonalFinance) | **titolare**, oppure Claude con approvazione per ogni messaggio | regola: si risponde alla domanda e il link compare solo quando è la fonte giusta. Niente spam |
| Associazioni (CNA, Confartigianato, Casartigiani), scuole edili (rete Formedil), collegi dei geometri | contatto del titolare; Claude prepara una proposta: moduli e calcolatori gratuiti per i loro iscritti, mezza giornata di formazione sull'uso dell'IA nei preventivi | sono i link con più autorità raggiungibili |
| Studi di commercialisti partner (modulo `/commercialista`, A-6) | si chiede un link "software consigliato" sul loro sito | |
| `llms.txt` (c'è già), pagina "PrevAI in breve" con i fatti dell'azienda, dati coerenti ovunque (nome, descrizione, logo, `sameAs` in `Organization`) | Claude | serve sia a Google sia agli assistenti IA, che citano le fonti più chiare |
| Registro startup innovative, elenchi di startup italiane | **titolare** (D26: requisiti e convenienza da verificare) | |

---

## 9. Pilastro 7 — Il widget sui siti delle imprese (link da tutta Italia, in automatico)

`public/widget.js` esiste già: le imprese lo mettono sul loro sito, raccoglie richieste e mostra "Stima calcolata con tecnologia PrevAI" con un link. Ogni impresa che lo usa diventa un link da un sito locale.

**Prima di spingerlo però va corretto.** Il pannello "Incentivi e bandi regionali 2026" del widget mostra bandi regionali a fondo perduto con **importi fissi scritti nel codice** (es. "Bando Efficienza e Riscaldamento Regione Lombardia 2026 — 5.000 €", "Bando Rigenerazione Sostenibile Veneto 2026 — 3.000 €") e detrazioni calcolate con percentuali fisse (50 / 65 / 75%). Non c'è nessuna fonte verificata dietro, ed è proprio il tipo di dato inventato che il titolare ha già fatto togliere. Ora finisce sui siti delle imprese clienti, davanti ai loro clienti. WIDGET-1 lo toglie, oppure lo collega a regole verificate con la data in vista.

Poi:
- il link "powered by" si scrive nel codice da incollare come **HTML statico** accanto allo script, non solo generato dal JavaScript;
- una pagina pubblica `/widget/` che spiega come metterlo, con il codice pronto;
- facoltativo (D25): badge "Preventivi digitali con PrevAI" per il sito delle imprese, che porta alla loro pagina pubblica.

---

## 10. Prerequisiti tecnici (prima di tutto il resto)

- **Collegamenti interni dal blog** (90% delle impressioni) ai nuovi archivi: ogni articolo "quanto costa X" linka la pagina `/prezzi/X/`, il modulo giusto e il calcolatore giusto.
- **Base dei backlink**: esportazione del report Link di GSC (domini e pagine più linkate) in `docs/seo/link-base-2026-12.csv`, per misurare i progressi.
- **CTR 0,8%**: va rivisto pagina per pagina con il metodo già usato il 4/12 (guardare prima le posizioni delle singole query).
- Controllo dell'indicizzazione delle nuove sezioni e della sitemap a ogni rilascio; richieste di indicizzazione nell'ordine di `INDICIZZAZIONE-PRIORITA.md`.

---

## 11. Sequenza delle fasi

| # | Fase | Contenuto | Sforzo | Dipende da |
|---|---|---|---|---|
| 70 | **SEO-BASE-1** | Base dei link da GSC, collegamenti interni dal blog, revisione CTR delle 10 pagine con più impressioni, KPI in `docs/seo/` | 1 g | — |
| 71 | **WIDGET-1** | Tolti o verificati i bandi inventati nel widget; link "powered by" statico; pagina `/widget/` | 1 g | — |
| 72 | **PREZZARIO-0** | Censimento delle ~23 fonti (regioni, province autonome, province toscane): anno, delibera, formato, licenza, spese generali e utile, URL. Tabella in `docs/seo/PREZZARI-FONTI.md` | 1 g | — |
| 73 | **PREZZARIO-1** | Import (XML/XLS/ODS → JSON statico nel repo, come `data/citta/`), scelta delle 150 lavorazioni, corrispondenze confermate, test che il build si fermi se un valore non ha fonte | 3–4 g | 72, D21 |
| 74 | **PREZZARIO-2** | Pagine `/prezzi/`, `/prezzi/<lavorazione>/`, `/prezzi/regione/<regione>/` prerenderizzate, mappa, schema `Dataset`, sitemap | 2–3 g | 73, D22 |
| 75 | **PREZZARIO-3** | CSV con licenza, "Cita questo dato", codice da incorporare (tabella e mappa) | 1 g | 74 |
| 76 | **MODELLI-2** | Biblioteca da 9 a ~60 moduli (§4) | 3 g | — |
| 77 | **STRUMENTI-2** | Da 5 a 15 calcolatori + "Inseriscilo sul tuo sito" per tutti | 3 g | — |
| 78 | **GEO-2** | 20 pagine regionali, capoluoghi mancanti, regola "città × mestiere solo con domanda", revisione delle 595 pagine a marzo 2027 | 2 g | 74 |
| 79 | **PR-1** | Primo rapporto delle 20 regioni + comunicato nazionale e 20 regionali + elenco di 120 contatti; gli invii li fa il titolare | 2 g + invii | 75, D23 |
| 80 | **PRESENZA-1** | Testi e materiali per tutte le schede del §8; il titolare crea gli account | 1 g + titolare | — |
| 81 | **MISURA-1** | Rapporto mensile automatico (GSC, DR, domini che ci linkano, citazioni) contro gli obiettivi del §12 | ½ g, poi ricorrente | 70 |

Ordine consigliato: **70 → 71 → 72 → 73 → 74 → 75 → 79** (la catena dei dati arriva alla prima uscita stampa in circa 3 settimane di lavoro), con **76, 77, 80** in mezzo quando la catena aspetta una decisione. Una fase alla volta, come da regola 1 di PIANO-AZIONE.

---

## 12. Come si misura (obiettivi, non previsioni)

| Indicatore | Oggi | Obiettivo 3 mesi (marzo 2027) | Obiettivo 6 mesi (giugno 2027) |
|---|---|---|---|
| Domain Rating (Ahrefs gratuito) | 7 | 15 | 25 |
| Domini che ci linkano (report Link di GSC) | base in SEO-BASE-1 | +40 | +120 |
| Clic organici su 28 giorni | 409 | 1.500 | 4.000 |
| Posizione media delle query di costo | 38 | 20 | 12 |
| Regioni con query locali che ci mostrano (fuori dalla Lombardia) | ~0 | 10 | 20 |
| Citazioni sulla stampa con link | 0 | 5 | 20 |
| Siti con un nostro calcolatore, tabella o widget incorporato | n.d. | 15 | 60 |

Revisione mensile in MISURA-1; se dopo 3 mesi un pilastro non muove i suoi numeri, si sposta il tempo sugli altri.

---

## 13. Decisioni del titolare

| ID | Decisione | Proposta | Serve per |
|---|---|---|---|
| D21 | Licenza dei nostri dati e moduli | ✅ **approvata il 2026-12-14**: CC BY 4.0, chiunque li riusa linkando PrevAI | PREZZARIO-1, MODELLI-2 |
| D22 | Nome pubblico dell'archivio prezzi | "Prezzi ufficiali dei lavori — PrevAI" (descrittivo, cercabile); alternative: "Prezzario Italia PrevAI". **Approvata il 2026-12-15: "Prezzi ufficiali dei lavori — PrevAI"** | PREZZARIO-2 |
| D23 | Chi invia i comunicati e da quale indirizzo | il titolare, da un indirizzo stampa@prevai.it, firma "Il team di PrevAI" | PR-1 |
| D24 | Sondaggio agli artigiani sì o no, ed eventuale piccolo incentivo (es. un mese gratis) | sì, dopo PR-1 | PR-2 |
| D25 | Badge per i siti delle imprese e "powered by" nel widget: obbligatorio nei piani gratuiti, facoltativo in quelli a pagamento | sì | WIDGET-1 |
| D26 | Iscrizione al registro delle startup innovative | da valutare col commercialista (requisiti e convenienza) | PRESENZA-1 |

---

## 14. Cosa Claude non fa da solo

Creare account su piattaforme terze, pubblicare post o risposte su forum e social, inviare comunicati o email a giornalisti, accettare termini d'uso: li fa il titolare, oppure Claude con un sì esplicito per ogni singolo invio. Claude prepara tutto il materiale e costruisce tutto ciò che sta su prevai.it.

---

## Fonti consultate il 9/12/2026
- Search Console `sc-domain:prevai.it`, report Prestazioni, 28 giorni.
- Ahrefs Domain Rating gratuito per prevai.it e i concorrenti.
- Prezzari regionali 2026: [Lombardia](https://www.regione.lombardia.it/infrastrutture-trasporti-e-mobilita/opere-pubbliche/prezzario-regionale-dei-lavori-pubblici/ser-prezzario-infr) · [Veneto](https://www.regione.veneto.it/web/lavori-pubblici/prezzario-regionale) · [Toscana](https://www.regione.toscana.it/-/prezzario-dei-lavori-2026-della-toscana) · [Piemonte](https://www.regione.piemonte.it/web/temi/protezione-civile-difesa-suolo-opere-pubbliche/prezzario-regione-piemonte-annualita-dal-2000-al-2026) · [Friuli Venezia Giulia](https://www.regione.fvg.it/rafvg/cms/RAFVG/infrastrutture-lavori-pubblici/lavori-pubblici/prezzario-2026/) · [Emilia-Romagna via CCIAA Ravenna](https://www.ra.camcom.it/print/pdf/node/1514) · [aggregatore TeamSystem](https://www.teamsystem.com/construction/prezzari/tutte-le-regioni/)
- Categorie Capterra Italia: [stima costi di costruzione](https://www.capterra.it/directory/31306/residential-construction-estimating/software) · [preventivi ristrutturazioni](https://www.capterra.it/directory/31307/remodeling-estimating/software) · [software per l'edilizia](https://www.capterra.it/directory/30057/construction-management/software)
