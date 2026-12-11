# PrevAI — Due funnel: clienti finali e imprese

> **2026-12-10, FUNNEL-7 (riga 88):** il modello "max 3 imprese a turno, incluso nei piani a pagamento" descritto sotto è superato. Ora la richiesta **si prende**: la vedono tutte le imprese della zona senza contatti, la prima che la prende la riceve da sola; inclusa con Capomastro e Su misura, 5 € con gli altri piani; Su misura ha 2 ore di esclusiva. Dettagli nel diario di PIANO-AZIONE.md.

**Creato:** 2026-12-10 · righe **82–87** di `PIANO-AZIONE.md`, decisioni **D27–D29**.
**Scelta del titolare (2026-12-10):** le richieste dei clienti finali vanno a **fino a 3 imprese PrevAI dello stesso mestiere e della stessa provincia**, **incluse nei piani a pagamento** (non si vendono a contatto).

---

## 1. Perché due funnel e uno solo motore

Chi arriva su prevai.it è di due tipi:

| | Chi è | Da dove arriva oggi (GSC, 28 g al 9/12) | Cosa vuole |
|---|---|---|---|
| **Clienti finali** | chi deve far fare un lavoro in casa | articoli "quanto costa…" e "prezzi…": 376 query, 5.791 impressioni, posizione 38 | sapere il prezzo giusto e trovare un'impresa seria |
| **Imprese** | artigiani e piccole imprese, cioè chi paga PrevAI | "modello / fac simile / preventivo …": 92 query, 1.400 impressioni, 31 clic | fare preventivi più in fretta e trovare clienti |

Oggi **tutti** gli articoli chiudono con lo stesso invito: "Pronto a creare preventivi in 30 secondi? Inizia gratuitamente". Il cliente finale che legge "quanto costa il ponteggio" non è un'impresa: quell'invito per lui non ha senso, e il traffico più grande del sito si perde.

Il collegamento tra i due funnel è il motore della crescita:

```
cliente finale  →  richiesta di preventivo  →  fino a 3 imprese PrevAI della sua zona
                                                     ↑
impresa         ←  "ricevi richieste dalla tua zona" (incluse nel piano)
                ←  "a Bari 23 richieste di imbianchino questo mese, nessuna impresa PrevAI"
```

Più clienti arrivano, più vale il piano per le imprese; più imprese ci sono, più richieste trovano risposta.

---

## 2. Funnel dei clienti finali

| Fase | Pagina / strumento | Cosa misura |
|---|---|---|
| Scoperta | articoli "quanto costa" (oggi), archivio `/prezzi/` (righe 72–75), pagine regionali (riga 78) | impressioni e clic GSC |
| Valutazione | calcolatori di `/strumenti/`, guide "come confrontare i preventivi", "preventivo gonfiato", "acconti" | clic sui box "Strumenti gratuiti" |
| Richiesta | **`/richiedi-preventivo/`**: lavoro, CAP, tempi, descrizione, foto facoltative, contatto, consenso esplicito all'inoltro | richieste inviate |
| Abbinamento | fino a 3 imprese con piano attivo, mestiere e provincia giusti, che hanno acceso "Ricevi richieste" | richieste con almeno un'impresa |
| Esito | ogni impresa vede la richiesta tra i **Contatti** (lead) già esistenti; il cliente riceve un'email con i nomi delle imprese | preventivi inviati, accettati |

Regole:
- **Consenso separato e scritto in chiaro**: "Invia la mia richiesta a un massimo di 3 imprese della mia zona che usano PrevAI". Si registra base e data come per i lead del widget (`consent_source`).
- **Nessuna impresa disponibile**: il cliente lo sa subito ("al momento nessuna impresa PrevAI copre questa zona per questo lavoro"); la richiesta resta solo il tempo indicato nella privacy (proposta: 90 giorni) per contarla e, se lo ha chiesto, avvisarlo quando arriva un'impresa. Poi si cancella.
- **Mai più di 3 imprese**, mai la stessa richiesta venduta o riciclata.
- Disiscrizione con un clic, come per i lead.

## 3. Funnel delle imprese

| Fase | Pagina / strumento | Cosa misura |
|---|---|---|
| Scoperta | moduli Word, fac simile, calcolatori per artigiani (ricarico, tariffa oraria), articoli da artigiano, hub di settore | impressioni e clic GSC |
| Interesse | invito al piano legato al mestiere dell'articolo; pagina **`/imprese/richieste-clienti/`** con le richieste per provincia e mestiere (solo conteggi, nessun dato personale) | clic sull'invito |
| Iscrizione | `/sign-up/` → verifica email → onboarding | iscrizioni **con la pagina d'ingresso registrata** (FUNNEL-1) |
| Attivazione | primo preventivo; impostazione "Mestieri e zona" per ricevere richieste | primo preventivo, zona impostata |
| Abbonamento | piano a pagamento: preventivi illimitati **e** richieste dei clienti | conversioni Stripe |
| Recupero | email a chi si è iscritto e non ha fatto il primo preventivo (piattaforma campagne EMAIL-2) | ritorni |

## 4. Misura: prima di tutto sapere da dove arriva chi si iscrive

Oggi non lo sappiamo: Google Analytics non è leggibile da qui, e nel database non resta traccia della pagina d'ingresso. FUNNEL-1 registra il **primo contatto** (pagina d'ingresso, sito di provenienza, parametri UTM, data) nel browser alla prima visita e lo salva con l'account al primo accesso dopo l'iscrizione. Si perde solo chi si iscrive su un dispositivo e conferma l'email su un altro.

---

## 5. Fasi

| # | Fase | Contenuto | Sforzo | Note |
|---|---|---|---|---|
| 82 | **FUNNEL-1** | Primo contatto registrato e salvato all'iscrizione (migrazione 0031); ogni articolo del blog ha un pubblico (clienti o imprese) e chiude con l'invito giusto; l'invito ai clienti porta a `/richiedi-preventivo/` solo quando l'inoltro è acceso | 1 g | eseguita 2026-12-10 |
| 83 | **FUNNEL-2** | Pagina `/richiedi-preventivo/`, API pubblica con limiti e honeypot, tabella richieste, email di conferma al cliente, pulizia dopo 90 giorni. **Inoltro spento** (flag) finché non c'è D27 | 2 g | D27, D28 |
| 84 | **FUNNEL-3** | Impostazione impresa "Mestieri e zona" + interruttore "Ricevi richieste"; abbinamento (piano attivo, mestiere, provincia, max 3, rotazione equa); la richiesta diventa un lead nei Contatti dell'impresa con fonte `richiesta_prevai`; email all'impresa e al cliente | 2–3 g | si accende con D27 |
| 85 | **FUNNEL-4** | `/imprese/richieste-clienti/`: conteggi per provincia e mestiere (solo da 5 richieste in su per cella), invito all'iscrizione; i piani in `/#plans` dicono "richieste dei clienti della tua zona incluse" | 1 g | D29 |
| 86 | **FUNNEL-5** | Recupero: campagna automatica a chi si è iscritto senza fare il primo preventivo (3 email in 10 giorni), e a chi è in prova senza zona impostata | 1 g | usa EMAIL-2 |
| 87 | **FUNNEL-6** | Rapporto del funnel nell'admin: iscrizioni per pagina d'ingresso, richieste per provincia, richieste senza impresa, tasso di risposta delle imprese | 1 g | |

---

## 6. Decisioni del titolare

| ID | Decisione | Proposta | Serve per |
|---|---|---|---|
| D27 | **Testo privacy e consenso per l'inoltro delle richieste** alle imprese (PrevAI titolare del dato del cliente, comunicazione a max 3 imprese su consenso, conservazione 90 giorni). Va riletto da un legale o dal commercialista | bozza scritta in FUNNEL-2; l'inoltro resta spento finché il titolare non dice ok | FUNNEL-2/3 |
| D28 | **Quali piani ricevono le richieste** | tutti i piani a pagamento (Artigiano, Mastro, Capomastro); in prova no, così la prova spinge all'abbonamento | FUNNEL-3 |
| D29 | **Mostrare i conteggi pubblici delle richieste** per provincia e mestiere | sì, solo celle con almeno 5 richieste, senza date precise | FUNNEL-4 |

## 7. Cosa non si fa

- Niente contatti venduti uno per uno, niente aste tra imprese.
- Niente recensioni, numeri di imprese o di richieste inventati per riempire le pagine: se una zona è vuota, la pagina lo dice.
- Niente inoltro senza consenso esplicito e testo privacy approvato.
