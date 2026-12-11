# D27 — Consenso e privacy per le richieste dei clienti (BOZZA)

**Stato:** bozza da approvare dal titolare, meglio con la revisione di un legale. Non è in produzione: il servizio resta chiuso finché la versione del consenso finisce in `-bozza` (`lib/config/src/richieste.ts`).
**Scritta il:** 2026-12-10, dal codice come funziona dopo FUNNEL-7 (la richiesta si "prende"). Se il codice cambia, il testo va riletto.

---

## 1. Cosa fa davvero il servizio (base dei testi)

- **Chi:** il cliente finale (privato o impresa) che compila `/richiedi-preventivo/`. Non ha un account PrevAI.
- **Dati raccolti:**
  - **lavoro** (uno dei 16 mestieri);
  - **provincia**, più il **CAP** se lo dà;
  - **tempi**;
  - **descrizione** del lavoro (testo libero);
  - **nome**, **email**, **telefono** (facoltativo);
  - la **pagina** da cui è partita la richiesta;
  - la **versione del testo del consenso** e la **data** del consenso.
- **Cosa succede (FUNNEL-7):**
  - la richiesta diventa **visibile a tutte le imprese** che hanno acceso "Ricevi richieste", fanno quel mestiere e coprono quella provincia, con qualsiasi piano;
  - le imprese vedono **lavoro, provincia, CAP, tempi e descrizione**, **mai nome, email o telefono**;
  - la **prima impresa che la prende** riceve nome, email e telefono, e la richiesta si chiude per tutte le altre: **i contatti vanno a una sola impresa**;
  - se in zona c'è un'impresa con il piano **Su misura**, per le prime **2 ore** la vedono e la possono prendere solo le imprese Su misura; poi si apre a tutte. Lo decide il software con queste regole, non una persona.
- **L'impresa paga PrevAI** per prendere una richiesta: **5 €** senza piano o con Artigiano e Mastro; **inclusa** con Capomastro e Su misura. Al cliente non costa niente.
- **Cosa riceve l'impresa che la prende:**
  - nei suoi Contatti: nome, email, telefono, lavoro, zona, tempi, descrizione, con una nota "non usare i dati per altro";
  - un'email, e rispondendo a quell'email scrive direttamente al cliente.
- **Cosa riceve il cliente:**
  - subito: un'email con il link per cancellare la richiesta ("le imprese della zona la vedono senza i tuoi contatti");
  - quando un'impresa la prende: il **nome e i contatti di quell'impresa**.
- **"Avvisatemi"** (casella facoltativa): se oggi nessuna impresa copre la zona, il sistema **riprova ogni giorno**. Quando trova imprese, **la rende visibile in automatico** e scrive al cliente. Senza la casella, la richiesta non riparte più.
- **Conservazione:**
  - PrevAI cancella la richiesta dopo **90 giorni**, o prima con il link: la cancellazione è vera, non una richiesta segnata come cancellata;
  - **la copia arrivata all'impresa che l'ha presa resta a lei**: è un lead nei suoi Contatti.
- **Pagamenti:** per ogni pagamento da 5 € PrevAI tiene una riga contabile (impresa, importo, quale richiesta), senza dati del cliente.
- **Conteggi pubblici** (D29, ancora spenti): solo numeri per provincia e mestiere, da 5 richieste in su.
- **Fornitori coinvolti:**
  - Vercel e Supabase: hosting e database, dati nell'UE (Irlanda);
  - Resend: invio delle email, USA;
  - Stripe: solo per il pagamento dell'impresa, nessun dato del cliente.
- **Nessuna IA sulle richieste.** Niente pubblicità ai clienti finali.

---

## 2. Testo del consenso (casella obbligatoria nel modulo)

È già nel codice (`RICHIESTE_CONSENSO_TESTO`), da approvare:

> Acconsento a che PrevAI mostri la mia richiesta (lavoro, zona, tempi e descrizione, senza nome né contatti) alle imprese della mia provincia che fanno questo lavoro, e dia i miei contatti (nome, email e, se l'ho indicato, telefono) solo alla prima impresa che la prende, perché mi contatti per questo preventivo. La richiesta si cancella da sola dopo 90 giorni, o prima con il link nell'email di conferma.

**Perché così:**
- dice **cosa vedono tutte** le imprese della zona e **cosa riceve una sola**;
- dice **per cosa**: solo questo preventivo, quindi niente pubblicità;
- dice come si revoca.

**Da valutare con il legale:** aggiungere "L'impresa tratterà i miei dati come titolare autonomo" e "Le imprese pagano PrevAI per questo servizio; per me è gratis" (punto 7.6).

Sotto il campo della descrizione il modulo ora dice: *"Le imprese leggono la descrizione prima di prendere la richiesta: non scrivere qui nome, indirizzo o telefono."*

## 3. Testo "avvisatemi" (casella facoltativa)

Già nel codice (`RICHIESTE_AVVISAMI_TESTO`):

> Se oggi nessuna impresa copre la mia zona, tenete la mia richiesta e mostratela alle imprese appena ce n'è una (entro 90 giorni), avvisandomi per email.

## 4. Informativa breve sotto il modulo

Sostituisce la riga "Titolare dei dati è PrevAI. Dettagli nella privacy policy.":

> Titolare del trattamento è **[RAGIONE SOCIALE, sede]**. Mostriamo la tua richiesta alle imprese della zona senza i tuoi contatti, e diamo i contatti solo all'impresa che la prende. Mai per pubblicità. Per accesso, rettifica o cancellazione scrivi a privacy@prevai.it. Tutti i dettagli nella [privacy policy](/privacy/#richieste-clienti).

---

## 5. Privacy policy — nuova sezione

Da inserire dopo la sezione 3, come **"3 bis"** per non rinumerare le altre, con l'ancora `#richieste-clienti`.

> ### 3 bis. Richieste di preventivo dei clienti
>
> Questa sezione riguarda chi chiede un preventivo dalla pagina "Richiedi un preventivo" senza avere un account PrevAI.
>
> **Dati che raccogliamo.**
> - Il lavoro da fare, la provincia (e il CAP, se lo indichi), i tempi e la descrizione che scrivi.
> - Nome, email e, se lo indichi, telefono.
> - La pagina del sito da cui hai inviato la richiesta.
> - La versione del testo di consenso che hai accettato e la data.
>
> **Perché e su quale base.** Per far arrivare la tua richiesta a un'impresa che può fare il lavoro e per scriverti su di essa: conferma, impresa che l'ha presa, eventuale avviso se oggi nessuna impresa copre la tua zona. La base giuridica è il tuo **consenso** (art. 6.1.a GDPR), che dai con la casella del modulo. Senza consenso non possiamo mostrare la richiesta. Puoi revocarlo quando vuoi cancellando la richiesta; la revoca non tocca quello che è già stato comunicato.
>
> **Chi vede cosa.**
> - **Le imprese della tua provincia** iscritte a PrevAI che fanno quel lavoro e hanno attivato le richieste vedono il lavoro, la provincia, il CAP, i tempi e la descrizione. **Non vedono il tuo nome né i tuoi contatti.** Per questo ti chiediamo di non scrivere dati personali nella descrizione.
> - **La prima impresa che prende la richiesta** riceve anche nome, email e, se l'hai indicato, telefono. Da quel momento la richiesta si chiude: **nessun'altra impresa riceve i tuoi contatti**.
> - Le imprese con il piano Su misura possono prendere le richieste nuove nelle prime 2 ore; poi possono prenderle tutte. La regola la applica il software, senza valutazioni su di te.
> - Le imprese pagano PrevAI per prendere una richiesta o l'hanno inclusa nel loro abbonamento. Per te il servizio è gratuito.
> - Quando un'impresa prende la richiesta, ti scriviamo il suo nome e i suoi contatti.
> - L'impresa riceve i tuoi dati come **titolare autonomo del trattamento** e può usarli solo per contattarti su questo lavoro. Per i dati che ha ricevuto puoi rivolgerti anche direttamente a lei.
>
> **Fornitori.** Vercel Inc. e Supabase Inc. (hosting e database, server nell'UE) e Resend Inc. (invio delle email, Stati Uniti, sulla base delle clausole contrattuali standard o del Data Privacy Framework), come descritto nella sezione 5.
>
> **Per quanto tempo.**
> - Cancelliamo la richiesta dopo **90 giorni**, o prima se usi il link "cancella la mia richiesta" nell'email di conferma: la cancellazione è definitiva.
> - La copia che ha ricevuto l'impresa che l'ha presa è conservata da lei, secondo le sue regole.
>
> **"Avvisatemi".** Se spunti la casella e oggi nessuna impresa copre la tua zona, conserviamo la richiesta. Appena un'impresa adatta si attiva, entro i 90 giorni, la rendiamo visibile e ti avvisiamo per email.
>
> **Cosa non facciamo.**
> - Non usiamo questi dati per pubblicità, né nostra né di altri.
> - Non diamo i tuoi contatti a nessun'altra impresa oltre a quella che ha preso la richiesta.
> - Possiamo pubblicare **numeri aggregati** (quante richieste per provincia e lavoro), solo quando superano le 5 richieste, così che non si possa risalire a nessuno.
>
> **I tuoi diritti.** Gli stessi della sezione 6: accesso, rettifica, cancellazione, limitazione, opposizione, reclamo al Garante. Scrivi a privacy@prevai.it.

## 6. Altre modifiche alla privacy policy

- **Sezione 4 (Conservazione):** aggiungere
  > Richieste di preventivo dei clienti (sezione 3 bis): 90 giorni dall'invio, o meno se la richiesta viene cancellata con il link. Registrazioni dei pagamenti delle imprese per le richieste: 10 anni, come gli altri documenti contabili.
- **Sezione 5 (Destinatari):** la frase "Non vendiamo né cediamo i dati a terzi per finalità di marketing" va riletta: ora un'impresa **paga** per ricevere i contatti di un cliente, con il suo consenso. Proposta:
  > Non vendiamo né cediamo dati a terzi per finalità di marketing. Comunichiamo dati personali a terzi solo nei casi descritti in questa informativa: in particolare, con il consenso di chi la invia, i contatti di una richiesta di preventivo all'impresa che la prende (sezione 3 bis).
- **Sezione 2 (Dati raccolti):** aggiungere una riga
  > Richieste di preventivo: se non hai un account e chiedi un preventivo, vedi la sezione 3 bis.
- **"Ultimo aggiornamento":** la data del giorno in cui si pubblica.
- **Sezione 9:** chi ha già un account va avvisato della modifica. La sezione prevede 14 giorni di preavviso via email o avviso nella piattaforma; la nuova sezione riguarda soprattutto chi non ha account, ma le imprese ricevono un nuovo tipo di dato.

---

## 7. Punti aperti — li decide il titolare (con il legale)

1. **Identità del titolare.** L'art. 13 chiede l'identità e i dati di contatto del titolare. Oggi la privacy policy dice solo "PrevAI" e privacy@prevai.it. Per chi **non ha un account** e dà i suoi dati, il legale dirà se basta. Nei testi sopra resta il segnaposto **[RAGIONE SOCIALE, sede]**, lasciato vuoto per scelta del titolare (2026-12-10).
2. **Base giuridica.** Ho proposto il **consenso** (art. 6.1.a), perché il codice lo registra già con versione e data e la casella è obbligatoria. L'alternativa è l'**esecuzione di misure precontrattuali chieste dall'interessato** (art. 6.1.b), con la casella solo informativa. Il legale sceglie; il codice funziona con entrambe.
3. **Obblighi delle imprese.** L'impresa che prende la richiesta diventa titolare autonomo. Va deciso se aggiungere ai **Termini di servizio** (art. 9) una clausola sulle richieste:
   - usare i dati solo per quel preventivo;
   - dare al cliente la propria informativa (art. 14) al primo contatto;
   - cancellare il lead se il cliente lo chiede.

   La nota nel lead e l'email all'impresa lo dicono già in breve.
4. **Cancellazione e imprese.** Oggi il link cancella solo la copia di PrevAI. Il legale dirà se basta avvertirlo (come nei testi sopra) o se il link deve anche avvisare l'impresa di cancellare. Avvisarla è una piccola aggiunta al codice.
5. **Versione del consenso.** All'approvazione la versione diventa per esempio `2026-12-XX` (senza `-bozza`). Le richieste salvano la versione accettata, quindi testi diversi nel tempo restano dimostrabili.
6. **Le imprese pagano per i contatti (FUNNEL-7).** Con i 5 € a richiesta PrevAI ricava dalla comunicazione dei contatti. Il legale dirà se va scritto anche nel testo del consenso (proposta sopra, sezione 2) e non solo in privacy policy. La mia indicazione: scriverlo, è più trasparente e costa una riga.
7. **La descrizione la leggono molte imprese.** È testo libero e il cliente potrebbe scriverci un indirizzo o un nome. Il modulo lo avverte; il legale dirà se basta.
8. **Fattura dei 5 €.** La Checkout di Stripe fa la ricevuta; va deciso con il commercialista se ogni richiesta pagata richiede una fattura elettronica a parte.

## 8. Per aprire il servizio, dopo l'approvazione

1. Se il legale cambia i testi delle sezioni 2–4, aggiornarli in `lib/config/src/richieste.ts` e nella pagina `/richiedi-preventivo/`; poi `RICHIESTE_CONSENSO_VERSIONE` senza `-bozza`.
2. Pubblicare la sezione 3 bis e le modifiche della sezione 6 in `privacy-policy.tsx`.
3. Su Vercel: `RICHIESTE_CLIENTI_ATTIVE=true`.
4. Nel codice: `RICHIESTE_CLIENTI_ATTIVE = true` in `src/data/richieste-attive.ts`. Questo accende gli inviti negli articoli, il riquadro dei piani, il link nel footer, la voce "Richieste" nel menu della dashboard, l'indicizzazione di `/imprese/richieste-clienti/` e l'email della zona di FUNNEL-5.
5. Prova completa in produzione: una richiesta vera, un'impresa di prova che la prende pagando 5 € e una che la prende inclusa nel piano, poi cancellazione con il link.
6. D29, i conteggi pubblici, si accende a parte con `RICHIESTE_CONTEGGI_PUBBLICI=true`, quando ci sono abbastanza richieste.
