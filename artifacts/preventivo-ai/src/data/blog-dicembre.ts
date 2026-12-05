// Corpi degli articoli di dicembre 2026 (metadati in ./blog-dicembre-index.ts).
// Prezzi indicativi posati, IVA esclusa, da confrontare con il prezzario
// regionale; norme citate per numero; esempi con cifre che tornano.

export const BLOG_DICEMBRE: Record<string, string> = {
  "quanto-costa-intonaco": `
<p>Nel 2026 un intonaco costa indicativamente <strong>15–25 € al mq</strong> se premiscelato e steso a macchina all'interno, <strong>25–40 € al mq</strong> se è un intonaco civile tradizionale a tre strati fatto a mano, e <strong>40–70 € al mq</strong> per gli intonaci deumidificanti su murature umide. Il prezzo cambia con il tipo di impasto, con lo stato del muro e con quanto lavoro di preparazione serve prima. Ecco le fasce, cosa comprendono e come scriverle in un preventivo che il cliente può confrontare.</p>

<h2>Prezzi al mq per tipo di intonaco</h2>
<table>
  <thead>
    <tr><th>Tipo</th><th>Uso tipico</th><th>Prezzo posato</th></tr>
  </thead>
  <tbody>
    <tr><td>Premiscelato calce-cemento a macchina (rinzaffo e arriccio)</td><td>Interni di nuove costruzioni e ristrutturazioni</td><td>15–25 €/mq</td></tr>
    <tr><td>Premiscelato con finitura a civile o rasante</td><td>Interni pronti da pitturare</td><td>20–32 €/mq</td></tr>
    <tr><td>Civile tradizionale a tre strati, a mano</td><td>Restauri, piccole superfici, murature irregolari</td><td>25–40 €/mq</td></tr>
    <tr><td>Intonaco esterno di facciata</td><td>Facciate, ponteggio a parte</td><td>20–35 €/mq</td></tr>
    <tr><td>Termointonaco (con inerti isolanti)</td><td>Miglioramento termico leggero</td><td>30–50 €/mq</td></tr>
    <tr><td>Deumidificante o macroporoso</td><td>Murature con umidità di risalita</td><td>40–70 €/mq</td></tr>
    <tr><td>Rimozione dell'intonaco esistente</td><td>Prima del rifacimento</td><td>8–15 €/mq, smaltimento a parte</td></tr>
  </tbody>
</table>
<p>Sono prezzi di mercato indicativi, con materiale e manodopera, IVA esclusa. Il riferimento più solido per la tua zona è la voce corrispondente del <a href="/blog/prezzari-regionali-lavori-edili/">prezzario regionale</a>, che descrive con precisione strati e spessori compresi.</p>

<h2>Cosa fa salire il prezzo</h2>
<ul>
  <li><strong>Stato del supporto</strong>: un muro nuovo in laterizio si intonaca subito; uno vecchio va spicconato, pulito, a volte consolidato con rete porta-intonaco.</li>
  <li><strong>Spessore</strong>: le pareti fuori piombo richiedono più materiale. I prezzari indicano lo spessore compreso (spesso intorno a 1,5 cm) e una maggiorazione per ogni centimetro in più.</li>
  <li><strong>Accessori</strong>: paraspigoli, guide, reti nei punti di giunzione tra materiali diversi, che evitano le crepe.</li>
  <li><strong>Altezza e accesso</strong>: oltre i 3–3,5 m servono trabattelli o ponteggi; in facciata il ponteggio è una voce a sé (vedi <a href="/blog/quanto-costa-ponteggio/">quanto costa un ponteggio</a>).</li>
  <li><strong>Umidità</strong>: su un muro umido un intonaco normale si stacca. Prima va capita la causa; l'intonaco deumidificante aiuta a smaltire l'umidità ma non la elimina se la causa resta.</li>
</ul>

<h2>Come si misura</h2>
<p>Gli intonaci si misurano in mq di superficie effettivamente lavorata. Molti prezzari usano il criterio "vuoto per pieno": le aperture fino a una certa superficie (spesso 4 mq) non si detraggono, perché il lavoro su spallette e spigoli compensa la superficie mancante. Qualunque regola tu usi, scrivila nel preventivo. Per calcolare i mq di pareti e soffitti stanza per stanza c'è il <a href="/strumenti/calcolo-pittura-pareti/">calcolatore dei mq delle pareti</a>, che permette di scegliere se detrarre le aperture.</p>

<h2>Esempio di preventivo</h2>
<p>Rifacimento degli intonaci interni di un appartamento: 160 mq di pareti con intonaco vecchio e ammalorato.</p>
<table>
  <thead>
    <tr><th>Voce</th><th>Quantità</th><th>Prezzo unitario</th><th>Importo</th></tr>
  </thead>
  <tbody>
    <tr><td>Rimozione intonaco esistente fino al vivo della muratura</td><td>160 mq</td><td>11 €</td><td>1.760 €</td></tr>
    <tr><td>Carico, trasporto e smaltimento macerie</td><td>a corpo</td><td></td><td>650 €</td></tr>
    <tr><td>Rete porta-intonaco nei punti critici</td><td>20 mq</td><td>9 €</td><td>180 €</td></tr>
    <tr><td>Intonaco premiscelato calce-cemento a macchina, sp. 1,5 cm</td><td>160 mq</td><td>19 €</td><td>3.040 €</td></tr>
    <tr><td>Finitura a civile fine</td><td>160 mq</td><td>7 €</td><td>1.120 €</td></tr>
    <tr><td>Paraspigoli zincati</td><td>40 ml</td><td>4 €</td><td>160 €</td></tr>
    <tr><td><strong>Totale imponibile</strong></td><td></td><td></td><td><strong>6.910 €</strong></td></tr>
  </tbody>
</table>
<p>Su un'abitazione privata, come manutenzione straordinaria, l'IVA è di norma al 10%: 691 €, totale 7.601 €. Per i casi particolari (immobili non abitativi, subappalti, regime forfettario) c'è il <a href="/strumenti/calcolo-iva-lavori-edili/">calcolatore dell'IVA sui lavori edili</a>. Lo smaltimento delle macerie ha regole proprie: vedi <a href="/blog/quanto-costa-smaltimento-macerie/">quanto costa smaltire le macerie</a>.</p>

<h2>Tempi</h2>
<p>Un intonaco di fondo ha bisogno di asciugare prima della finitura e della pittura: in condizioni normali si calcolano alcuni giorni per la finitura e qualche settimana prima di pitturare, secondo spessore, stagione e ventilazione. Le schede tecniche dei premiscelati indicano i tempi minimi. Mettere questi tempi nel cronoprogramma evita le contestazioni per macchie e cavillature.</p>

<h2>Domande frequenti</h2>
<h3>Meglio intonaco a macchina o a mano?</h3>
<p>A macchina è più veloce e costa meno sulle grandi superfici; a mano si usa per piccole riprese, restauri e murature irregolari dove serve più controllo.</p>
<h3>Si può rasare sopra un intonaco vecchio invece di rifarlo?</h3>
<p>Sì, se l'intonaco è ben aderente e senza umidità: basta una rasatura. Se suona vuoto battendolo o si sbriciola, va rimosso. Vedi <a href="/blog/quanto-costa-rasatura-pareti/">quanto costa la rasatura delle pareti</a>.</p>
<h3>L'intonaco è compreso nel prezzo della tinteggiatura?</h3>
<p>No. La tinteggiatura comprende al massimo piccole stuccature; intonaco e rasatura sono lavorazioni separate, da indicare con voci proprie.</p>
<p>Per trasformare il sopralluogo in un preventivo con voci, quantità e IVA puoi usare il <a href="/preventivi/muratore/">generatore di preventivi per muratori</a>.</p>
`,

  "quanto-costa-rasatura-pareti": `
<p>Rasare una parete costa nel 2026 indicativamente <strong>8–15 € al mq</strong> su intonaco civile in buono stato, <strong>15–25 € al mq</strong> sopra vecchie piastrelle (con promotore di adesione e rete) e <strong>6–12 € al mq</strong> per la rasatura completa del cartongesso. Il prezzo dipende da quante mani servono, dallo stato del supporto e dalla finitura richiesta. Ecco quando la rasatura è necessaria, cosa comprende e come metterla nel preventivo.</p>

<h2>Quando serve la rasatura</h2>
<ul>
  <li><strong>Muri irregolari</strong>: crepe superficiali, riprese di vecchie tracce, intonaci "a buccia d'arancia" che con le pitture moderne opache o le luci radenti mostrano ogni difetto.</li>
  <li><strong>Dopo la rimozione della carta da parati</strong>: la colla e gli strappi lasciano una superficie che la pittura non copre.</li>
  <li><strong>Sopra le piastrelle</strong>: per rinnovare un bagno o una cucina senza demolire, con rasanti specifici e una rete in fibra di vetro.</li>
  <li><strong>Cartongesso</strong>: per una finitura liscia su tutta la lastra, non solo sui giunti (il livello più alto di finitura delle lastre).</li>
</ul>

<h2>Prezzi al mq</h2>
<table>
  <thead>
    <tr><th>Lavorazione</th><th>Prezzo indicativo</th></tr>
  </thead>
  <tbody>
    <tr><td>Rasatura a una mano su intonaco civile</td><td>8–11 €/mq</td></tr>
    <tr><td>Rasatura a due mani con carteggiatura</td><td>11–15 €/mq</td></tr>
    <tr><td>Rasatura armata con rete su pareti con cavillature</td><td>14–20 €/mq</td></tr>
    <tr><td>Rasatura su piastrelle con promotore di adesione e rete</td><td>15–25 €/mq</td></tr>
    <tr><td>Rasatura totale di pareti in cartongesso</td><td>6–12 €/mq</td></tr>
    <tr><td>Rimozione della carta da parati</td><td>4–8 €/mq</td></tr>
  </tbody>
</table>
<p>Prezzi di materiale e manodopera, IVA esclusa, da adattare alla zona. Su superfici piccole conviene un minimo a corpo: preparare, proteggere e pulire costa lo stesso tempo per 10 mq o per 30.</p>

<h2>Come calcolare i mq</h2>
<p>La rasatura si misura come la tinteggiatura: perimetro della stanza per altezza, più il soffitto se va rasato, con la regola per porte e finestre dichiarata nel preventivo. Il <a href="/strumenti/calcolo-pittura-pareti/">calcolatore dei mq delle pareti</a> fa il conto stanza per stanza; la stessa superficie servirà poi per la pittura. Il metodo passo per passo è nella guida <a href="/blog/come-calcolare-mq-pareti-da-pitturare/">come calcolare i mq delle pareti da pitturare</a>.</p>

<h2>Le voci del preventivo</h2>
<ol>
  <li>protezione di pavimenti, infissi e arredi;</li>
  <li>preparazione: rimozione di parti incoerenti, apertura e stuccatura delle crepe;</li>
  <li>eventuale fissativo o promotore di adesione;</li>
  <li>rasatura con il numero di mani e il tipo di rasante (a base gesso, calce o cemento);</li>
  <li>carteggiatura e pulizia;</li>
  <li>tinteggiatura, se compresa, come voce separata.</li>
</ol>
<h3>Esempio</h3>
<p>Soggiorno con pareti segnate da vecchie tracce: 62 mq di pareti, due mani di rasante e due di pittura.</p>
<ul>
  <li>protezioni e preparazione, a corpo: 150 €;</li>
  <li>rasatura a due mani con carteggiatura, 62 mq × 13 € = 806 €;</li>
  <li>tinteggiatura a due mani con idropittura lavabile, 62 mq × 8 € = 496 €;</li>
  <li>totale imponibile 1.452 €; con IVA al 10% su un'abitazione privata 1.597,20 €.</li>
</ul>
<p>I prezzi della pittura sono nella guida <a href="/blog/quanto-costa-tinteggiatura-appartamento/">quanto costa tinteggiare un appartamento</a>.</p>

<h2>Tempi di asciugatura</h2>
<p>Ogni mano di rasante deve asciugare prima della successiva: con i rasanti in polvere di solito da alcune ore a un giorno, secondo spessore, temperatura e umidità. Rasanti a calce e cemento in spessore richiedono di più. Pitturare su un rasante non asciutto fa comparire macchie e aloni: meglio scrivere nel cronoprogramma un giorno di attesa in più che rifare la pittura.</p>

<h2>Domande frequenti</h2>
<h3>Rasatura o intonaco nuovo?</h3>
<p>Se l'intonaco esistente è aderente basta la rasatura. Se è distaccato, umido o si sbriciola va rifatto: vedi <a href="/blog/quanto-costa-intonaco/">quanto costa l'intonaco</a>.</p>
<h3>Si può rasare sopra la pittura vecchia?</h3>
<p>Sì, se la pittura è ben ancorata: si carteggia, si pulisce e si dà un fissativo o un promotore. Se la vecchia pittura si sfoglia va prima rimossa.</p>
<h3>La rasatura copre le crepe?</h3>
<p>Copre le cavillature superficiali, meglio se armata con rete. Una crepa che si muove (strutturale o tra materiali diversi) torna fuori: va capita prima di rasare.</p>
<p>Per il preventivo completo con mq, mani e IVA puoi partire dal <a href="/preventivi/imbianchino/">generatore per imbianchini</a>.</p>
`,

  "quanto-costa-riscaldamento-a-pavimento": `
<p>Un impianto di riscaldamento a pavimento costa nel 2026 indicativamente <strong>40–70 € al mq</strong> per la parte radiante (isolante, tubi, collettori e posa), a cui si aggiungono il <strong>massetto</strong> (20–35 € al mq), la termoregolazione delle stanze e il generatore di calore. In una ristrutturazione si sommano demolizioni e, a volte, sistemi a basso spessore più costosi. Ecco le voci, un esempio completo per 90 mq e cosa scrivere nel preventivo.</p>

<h2>Le voci di costo</h2>
<table>
  <thead>
    <tr><th>Voce</th><th>Prezzo indicativo</th><th>Note</th></tr>
  </thead>
  <tbody>
    <tr><td>Impianto radiante: pannello isolante, tubo, striscia perimetrale, posa</td><td>40–70 €/mq</td><td>Varia con spessore dell'isolante e passo dei tubi</td></tr>
    <tr><td>Collettore di distribuzione con cassetta</td><td>400–900 € ciascuno</td><td>Uno ogni 8–12 circuiti circa</td></tr>
    <tr><td>Massetto per pannelli radianti</td><td>20–35 €/mq</td><td>Tradizionale additivato o autolivellante</td></tr>
    <tr><td>Termoregolazione per stanza (termostato e testine)</td><td>150–300 € per zona</td><td>Di più con sistemi domotici</td></tr>
    <tr><td>Sistema ribassato a basso spessore (ristrutturazioni)</td><td>70–120 €/mq</td><td>Quando non si possono alzare le quote</td></tr>
    <tr><td>Progetto, prova di tenuta, primo avviamento</td><td>a corpo</td><td>Il progetto è spesso del termotecnico</td></tr>
  </tbody>
</table>
<p>Il generatore è a parte: con il pavimento radiante lavora a bassa temperatura, l'abbinamento più efficiente è la pompa di calore (vedi <a href="/blog/quanto-costa-pompa-di-calore/">quanto costa una pompa di calore</a>), ma funziona anche con una caldaia a condensazione (<a href="/blog/costo-sostituzione-caldaia-condensazione/">costo della caldaia a condensazione</a>).</p>

<h2>Nuova costruzione o ristrutturazione</h2>
<p>In una casa nuova il pavimento radiante si progetta dall'inizio e le quote si decidono di conseguenza: è il caso più economico. In ristrutturazione bisogna demolire il pavimento e il massetto esistenti, smaltire le macerie e verificare l'altezza disponibile: un sistema tradizionale richiede in genere 8–12 cm tra isolante, tubi e massetto, oltre al pavimento. Se le porte, le soglie o le altezze dei locali non lo permettono si usano sistemi a basso spessore, che costano di più al mq ma evitano di tagliare porte e infissi.</p>

<h2>Esempio di preventivo: 90 mq in ristrutturazione</h2>
<table>
  <thead>
    <tr><th>Voce</th><th>Quantità</th><th>Prezzo unitario</th><th>Importo</th></tr>
  </thead>
  <tbody>
    <tr><td>Demolizione pavimento e massetto esistenti</td><td>90 mq</td><td>18 €</td><td>1.620 €</td></tr>
    <tr><td>Smaltimento macerie</td><td>a corpo</td><td></td><td>900 €</td></tr>
    <tr><td>Impianto radiante: pannelli isolanti 30 mm, tubo, striscia perimetrale, posa</td><td>90 mq</td><td>52 €</td><td>4.680 €</td></tr>
    <tr><td>Collettore con cassetta e raccordi</td><td>1</td><td>750 €</td><td>750 €</td></tr>
    <tr><td>Prova di tenuta in pressione prima del getto</td><td>a corpo</td><td></td><td>200 €</td></tr>
    <tr><td>Massetto per pannelli radianti, 4,5 cm sopra i tubi</td><td>90 mq</td><td>26 €</td><td>2.340 €</td></tr>
    <tr><td>Termoregolazione: 5 zone con termostato e testine</td><td>5</td><td>220 €</td><td>1.100 €</td></tr>
    <tr><td><strong>Totale imponibile (generatore e pavimento esclusi)</strong></td><td></td><td></td><td><strong>11.590 €</strong></td></tr>
  </tbody>
</table>
<p>Per le quantità del getto (metri cubi e sacchi di premiscelato) c'è il <a href="/strumenti/calcolo-massetto/">calcolatore del massetto</a>; per l'IVA, che in ristrutturazione su un'abitazione è di norma al 10%, il <a href="/strumenti/calcolo-iva-lavori-edili/">calcolatore dell'IVA sui lavori edili</a>.</p>

<h2>Cosa non deve mancare nel preventivo</h2>
<ul>
  <li><strong>Dati del sistema</strong>: spessore e tipo di isolante, diametro e passo dei tubi, numero di circuiti. Il dimensionamento segue la norma UNI EN 1264.</li>
  <li><strong>Prova di tenuta</strong> dei circuiti in pressione prima del getto del massetto, con verbale.</li>
  <li><strong>Primo avviamento</strong>: il ciclo di riscaldamento graduale del massetto prima della posa del pavimento, con i tempi.</li>
  <li><strong>Compatibilità del pavimento</strong>: gres e pietra conducono bene il calore; il parquet va scelto adatto ai pannelli radianti e posato con umidità del massetto verificata.</li>
  <li><strong>Esclusioni chiare</strong>: generatore, pavimento, opere murarie per le cassette, pratiche per le detrazioni.</li>
</ul>

<h2>Domande frequenti</h2>
<h3>Il riscaldamento a pavimento consuma meno?</h3>
<p>Lavora con acqua a bassa temperatura (di solito 30–40 °C contro i 60–70 °C dei radiatori tradizionali), condizione in cui pompa di calore e caldaia a condensazione rendono meglio. Il risparmio reale dipende dall'isolamento della casa e dal generatore.</p>
<h3>Si può installare senza demolire il pavimento?</h3>
<p>Esistono sistemi ultrasottili posati sopra il pavimento esistente, con spessori di pochi centimetri; costano di più e vanno valutati con il progettista.</p>
<h3>Quanto tempo serve?</h3>
<p>La posa dell'impianto richiede pochi giorni; il massetto deve poi asciugare e fare il ciclo di primo avviamento prima del pavimento. Con un massetto tradizionale si parla di settimane, con gli autolivellanti o i rapidi meno: vedi <a href="/blog/quanto-costa-massetto/">quanto costa un massetto</a>.</p>
<p>Per preparare l'offerta con le voci giuste puoi usare il <a href="/preventivi/idraulico/">generatore di preventivi per idraulici</a>.</p>
`,

  "bonifico-parlante-ritenuta-artigiani": `
<p>Quando un cliente paga un lavoro con il <strong>bonifico parlante</strong>, quello richiesto per le detrazioni fiscali sui lavori in casa, la banca o le Poste trattengono una <strong>ritenuta d'acconto dell'11%</strong> all'impresa che riceve il pagamento. Non è un costo in più: è un anticipo delle imposte che l'impresa recupera. Ma pesa sulla liquidità, soprattutto nei lavori grandi e per chi è nel regime forfettario. Ecco come funziona, come si calcola e cosa scrivere nel preventivo.</p>

<h2>Che cos'è e da dove viene</h2>
<p>La ritenuta è prevista dall'art. 25 del D.L. 78/2010: sui bonifici disposti per pagare spese che danno diritto a detrazioni, la banca del beneficiario trattiene una percentuale a titolo di acconto delle imposte sul reddito. Dal 1° marzo 2024 la percentuale è passata dall'8% all'<strong>11%</strong> (L. 213/2023, art. 1, c. 88).</p>
<p>Il bonifico parlante è quello che riporta nella causale il riferimento alla norma della detrazione, il codice fiscale di chi detrae e la partita IVA o il codice fiscale dell'impresa. Senza questi dati, in genere, il cliente perde la detrazione: per questo è il cliente a chiederlo, e l'impresa non può rifiutarlo.</p>

<h2>Come si calcola</h2>
<p>La ritenuta si applica sull'importo del bonifico al netto dell'IVA. Secondo le istruzioni dell'Agenzia delle Entrate la banca, che non conosce l'aliquota della fattura, scorpora l'IVA all'aliquota ordinaria del 22% anche quando la fattura è al 10%.</p>
<h3>Esempio</h3>
<p>Fattura per la sostituzione degli infissi: imponibile 10.000 €, IVA 10% 1.000 €, totale 11.000 €, pagato con bonifico parlante.</p>
<ul>
  <li>base della ritenuta: 11.000 ÷ 1,22 = 9.016,39 €;</li>
  <li>ritenuta dell'11%: 991,80 €;</li>
  <li>accreditato all'impresa: 11.000 − 991,80 = 10.008,20 €.</li>
</ul>
<p>Per l'IVA giusta su infissi, caldaie e sanitari, con la regola dei beni significativi, usa il <a href="/strumenti/calcolo-iva-lavori-edili/">calcolatore dell'IVA sui lavori edili</a>.</p>

<h2>Come si recupera</h2>
<p>La ritenuta è un acconto: l'impresa la scomputa dalle imposte nella dichiarazione dei redditi dell'anno in cui ha incassato. Se le ritenute subite superano l'imposta dovuta, la differenza si usa in compensazione con l'F24 o si chiede a rimborso. Anche chi è nel <strong>regime forfettario</strong> subisce la ritenuta e la scomputa dall'imposta sostitutiva; con un'imposta del 5% o del 15% su un reddito forfettizzato, però, l'11% trattenuto sugli incassi può superare l'imposta dell'anno e generare un credito che torna disponibile solo dopo la dichiarazione. Come gestirlo nel tuo caso è una domanda per il commercialista.</p>
<p>Le ritenute subite risultano dalla Certificazione Unica che la banca invia: conviene controllare ogni anno che importi e partita IVA corrispondano agli incassi.</p>

<h2>Cosa scrivere nel preventivo</h2>
<ul>
  <li><strong>Modalità di pagamento</strong>: se il cliente vuole la detrazione, indicare che il pagamento avverrà con bonifico parlante e con i dati dell'impresa da inserire.</li>
  <li><strong>Acconti e SAL</strong>: la ritenuta si applica a ogni bonifico, quindi anche agli acconti. Un piano di pagamento a stati di avanzamento distribuisce l'effetto sulla liquidità (vedi <a href="/blog/sal-stato-avanzamento-lavori/">SAL, stato di avanzamento lavori</a>).</li>
  <li><strong>Importi chiari</strong>: il cliente paga il totale della fattura; la ritenuta la trattiene la banca dall'accredito. Il cliente non deve detrarla dall'importo del bonifico.</li>
  <li><strong>Fattura coerente</strong>: descrizione dei lavori, importi e dati devono corrispondere alla causale del bonifico.</li>
</ul>

<h2>Errori frequenti</h2>
<ul>
  <li>contare sull'incasso pieno per pagare i fornitori, e trovarsi con l'11% in meno sul conto;</li>
  <li>chiedere al cliente di pagare il netto, credendo di dover detrarre la ritenuta in fattura: in fattura non va indicata;</li>
  <li>non controllare la Certificazione Unica della banca e perdere ritenute da scomputare;</li>
  <li>accettare un bonifico ordinario per un lavoro con detrazione: il problema è del cliente, ma la lamentela arriva all'impresa.</li>
</ul>

<h2>Domande frequenti</h2>
<h3>La ritenuta si applica anche ai pagamenti con carta?</h3>
<p>No, la ritenuta dell'art. 25 riguarda i bonifici. Per molte detrazioni sui lavori edili, però, il bonifico parlante è l'unico mezzo di pagamento ammesso.</p>
<h3>Vale per tutte le detrazioni edilizie?</h3>
<p>Vale per i bonifici disposti per le spese che danno diritto alle detrazioni previste dalle norme sui lavori in casa (recupero edilizio, risparmio energetico e simili). Le regole delle singole agevolazioni sono nella <a href="/blog/bonus-edilizi-2026-guida-artigiani/">guida ai bonus edilizi 2026</a>.</p>
<h3>Devo indicarla in fattura?</h3>
<p>No. La fattura riporta imponibile, IVA e totale; la ritenuta la applica la banca all'accredito.</p>
`,

  "cliente-non-paga-cosa-fare": `
<p>Il lavoro è finito, la fattura è scaduta e il cliente non paga. Per un artigiano è uno dei problemi più costosi, perché i materiali e le ore sono già stati pagati. Esiste un percorso preciso, dal sollecito gentile al decreto ingiuntivo, e ogni passo funziona meglio se il preventivo e il contratto erano scritti bene. Ecco i passi in ordine, i costi e come prevenire il problema nei prossimi lavori.</p>

<h2>1. Il sollecito</h2>
<p>Pochi giorni dopo la scadenza basta un messaggio o una telefonata: molte fatture restano non pagate per dimenticanza o per un dubbio sul lavoro. Se c'è una contestazione è meglio saperlo subito, finché il cantiere è fresco e si può rimediare. Dopo il primo contatto, un sollecito scritto (email o WhatsApp) con numero e importo della fattura lascia traccia della richiesta.</p>

<h2>2. La messa in mora</h2>
<p>Se il sollecito non basta, si invia una richiesta formale di pagamento con raccomandata con ricevuta di ritorno o PEC: è la costituzione in mora del debitore (art. 1219 c.c.). Deve indicare il lavoro, la fattura, l'importo, un termine per pagare (di solito 15 giorni) e l'avviso che, in mancanza, si procederà per vie legali. Spesso la lettera di un avvocato ottiene il pagamento senza andare oltre.</p>

<h2>3. Gli interessi</h2>
<ul>
  <li><strong>Se il cliente è un'impresa o un professionista</strong> si applica il D.Lgs. 231/2002: gli interessi di mora decorrono automaticamente dalla scadenza, al tasso di riferimento della BCE più 8 punti, e si ha diritto a 40 € forfettari per le spese di recupero, senza bisogno di sollecito.</li>
  <li><strong>Se il cliente è un privato</strong> sono dovuti gli interessi legali dalla messa in mora (art. 1224 c.c.); dalla domanda giudiziale il tasso sale a quello dei ritardi nelle transazioni commerciali (art. 1284, c. 4, c.c.).</li>
</ul>

<h2>4. Il decreto ingiuntivo</h2>
<p>Se il cliente continua a non pagare, lo strumento più rapido è il <strong>decreto ingiuntivo</strong> (art. 633 c.p.c.): l'avvocato deposita un ricorso con la prova scritta del credito e il giudice, senza sentire il debitore, gli ordina di pagare. Per l'impresa sono prova scritta anche gli estratti autentici delle scritture contabili (art. 634 c.p.c.); aiutano molto il preventivo firmato, il contratto, i verbali di consegna e le comunicazioni in cui il cliente riconosce il lavoro.</p>
<p>Il cliente ha 40 giorni dalla notifica per fare opposizione (art. 641 c.p.c.). Se non si oppone il decreto diventa definitivo e si può procedere con il pignoramento. Per i decreti ingiuntivi non serve passare prima dalla mediazione o dalla negoziazione assistita.</p>
<p>I costi (contributo unificato, notifiche, compenso dell'avvocato) crescono con il valore della causa; con un decreto accolto vengono di norma posti a carico del debitore, ma bisogna anticiparli. Per piccole somme conviene valutare con l'avvocato se e come procedere.</p>

<h2>Quando il cliente contesta il lavoro</h2>
<p>Se il cliente non paga perché sostiene che il lavoro ha difetti, la questione cambia: in un appalto il committente può denunciare i vizi e chiedere che vengano eliminati o che il prezzo venga ridotto (artt. 1667–1668 c.c.). A volte conviene sistemare il difetto e chiudere, piuttosto che rischiare una causa con una perizia. Foto del cantiere, verbale di fine lavori firmato e varianti scritte sono le prove migliori. Vedi anche <a href="/blog/garanzia-lavori-artigiani-diritti/">la garanzia sui lavori degli artigiani</a>.</p>

<h2>Prevenire: il preventivo che fa pagare</h2>
<ul>
  <li><strong>Firma del cliente</strong> sul preventivo o sul contratto, con descrizione chiara di cosa è compreso e cosa no. Vedi <a href="/blog/differenza-preventivo-contratto-appalto/">la differenza tra preventivo e contratto d'appalto</a>.</li>
  <li><strong>Acconto</strong> alla firma, che copra almeno i materiali da ordinare.</li>
  <li><strong>Pagamenti a stati di avanzamento</strong> sui lavori lunghi: se un SAL non viene pagato si sa presto, non a fine cantiere (vedi <a href="/blog/sal-stato-avanzamento-lavori/">SAL, stato di avanzamento lavori</a>).</li>
  <li><strong>Varianti per iscritto</strong>, con il prezzo, prima di eseguirle: sono la prima causa di discussione sul saldo (vedi <a href="/blog/varianti-in-corso-opera/">varianti in corso d'opera</a>).</li>
  <li><strong>Scadenze e modalità</strong> di pagamento scritte nel preventivo, con l'indicazione degli interessi in caso di ritardo.</li>
</ul>
<p>Con PrevAI il cliente accetta e firma il preventivo online, e i pagamenti a stati di avanzamento si seguono dal cantiere: prova il <a href="/preventivi/edilizia/">generatore di preventivi per imprese edili</a>.</p>

<h2>Domande frequenti</h2>
<h3>Posso fermare i lavori se il cliente non paga un acconto?</h3>
<p>In un contratto a prestazioni corrispettive una parte può rifiutarsi di adempiere se l'altra non adempie la propria (art. 1460 c.c.), ma la sospensione deve essere proporzionata e in buona fede. Prima di fermare un cantiere è meglio una comunicazione scritta e, nei casi importanti, il parere di un avvocato.</p>
<h3>Entro quanto tempo posso chiedere il pagamento?</h3>
<p>Il termine ordinario di prescrizione dei crediti è di dieci anni (art. 2946 c.c.), ma aspettare non conviene mai: le prove si perdono e il cliente può diventare insolvente.</p>
<h3>Un messaggio WhatsApp vale come prova?</h3>
<p>Può essere usato come prova, ma per la messa in mora è meglio un mezzo che certifichi l'invio e la ricezione, come la PEC o la raccomandata con ricevuta di ritorno.</p>
`,

  "quanto-chiedere-all-ora-artigiano": `
<p>Molti artigiani fissano la tariffa oraria guardando quella dei colleghi. Il problema è che i colleghi hanno costi, ore e obiettivi diversi, e che una tariffa copiata può non coprire neanche le spese. La tariffa giusta si calcola partendo da tre numeri: quanto vuoi guadagnare, quanto ti costa l'attività in un anno e quante ore riesci davvero a fatturare. Ecco il metodo, un esempio completo e gli errori più comuni.</p>

<h2>La formula</h2>
<p><strong>Tariffa oraria = (costi annui dell'attività + reddito lordo necessario) ÷ ore fatturabili in un anno</strong></p>
<p>Il reddito lordo necessario è quello che, tolti contributi e tasse, lascia il guadagno netto che ti serve. I materiali restano fuori: si fatturano a parte con il loro ricarico.</p>

<h2>1. Le ore davvero fatturabili</h2>
<p>È l'errore più grande: dividere per tutte le ore lavorate. Un anno ha circa 46 settimane di lavoro, tolte ferie, festività e qualche giorno di malattia: a 40 ore sono 1.840 ore. Ma una parte di queste non si può fatturare a nessuno:</p>
<ul>
  <li>sopralluoghi e preventivi, anche quelli che non diventano lavori;</li>
  <li>spostamenti tra un cantiere e l'altro e il carico del furgone;</li>
  <li>acquisti, ritiri, resi;</li>
  <li>fatture, solleciti, telefonate, burocrazia.</li>
</ul>
<p>Per molti artigiani le ore fatturabili sono tra il 60 e il 75% di quelle lavorate. Con il 65% restano circa 1.200 ore l'anno. Tieni traccia per un mese di come passi davvero le giornate: il numero vero vale più di qualsiasi stima.</p>

<h2>2. I costi annui dell'attività</h2>
<table>
  <thead>
    <tr><th>Voce</th><th>Esempio annuo</th></tr>
  </thead>
  <tbody>
    <tr><td>Furgone: rata o ammortamento, assicurazione, carburante, manutenzione</td><td>7.000 €</td></tr>
    <tr><td>Attrezzatura e sua sostituzione</td><td>2.000 €</td></tr>
    <tr><td>Assicurazione di responsabilità civile</td><td>1.200 €</td></tr>
    <tr><td>Commercialista, software, telefono</td><td>2.300 €</td></tr>
    <tr><td>Abbigliamento, sicurezza, formazione obbligatoria</td><td>800 €</td></tr>
    <tr><td>Magazzino o laboratorio, se c'è</td><td>—</td></tr>
    <tr><td><strong>Totale</strong></td><td><strong>13.300 €</strong></td></tr>
  </tbody>
</table>

<h2>3. Il reddito lordo necessario</h2>
<p>Parti dal guadagno netto che ti serve in un anno, per esempio 30.000 €. Su questo gravano i contributi previdenziali (per gli artigiani iscritti all'INPS circa il 24% del reddito, con un minimale fisso) e le imposte, che dipendono dal regime fiscale. In questo esempio ipotizziamo che contributi e imposte insieme pesino il 35% del reddito lordo: servono 30.000 ÷ 0,65 = 46.154 € di reddito lordo. La percentuale giusta per te te la dà il commercialista, in base al regime (forfettario o ordinario) e alla tua situazione.</p>

<h2>4. Il calcolo</h2>
<ul>
  <li>costi annui 13.300 € + reddito lordo 46.154 € = 59.454 €;</li>
  <li>diviso 1.200 ore fatturabili = <strong>49,55 € l'ora</strong>, IVA esclusa.</li>
</ul>
<p>Con le stesse spese ma 1.500 ore fatturabili la tariffa scende a 39,64 €; con 1.000 ore sale a 59,45 €. Per questo ridurre il tempo perso in preventivi e burocrazia vale quanto alzare i prezzi.</p>

<h2>Materiali e lavori a corpo</h2>
<p>La tariffa oraria remunera il tuo tempo. Sui materiali si applica un ricarico che copra il tempo di gestione (ordini, ritiri, resi, garanzia). Attenzione a non confondere <strong>ricarico</strong> e <strong>margine</strong>: un ricarico del 25% lascia un margine del 20% sul prezzo. Il <a href="/strumenti/calcolo-ricarico-margine/">calcolatore di ricarico e margine</a> fa il conto in entrambi i sensi; le formule sono nella guida <a href="/blog/ricarico-margine-artigiano/">ricarico e margine per artigiani</a>.</p>
<p>Nei lavori a corpo o al mq la tariffa oraria resta il controllo: stima le ore della lavorazione, moltiplicale per la tariffa, aggiungi i materiali con il ricarico e confronta il risultato con il prezzo al mq che proponi. Se il prezzo a corpo è sotto, stai lavorando sottocosto. Vedi anche <a href="/blog/come-fare-prezzo-lavori/">come fare il prezzo dei lavori</a>.</p>

<h2>Errori frequenti</h2>
<ul>
  <li>dividere per tutte le ore lavorate invece che per quelle fatturabili;</li>
  <li>dimenticare la sostituzione di furgone e attrezzi, che prima o poi arriva;</li>
  <li>considerare guadagno l'intero incasso, prima di contributi e tasse;</li>
  <li>non fatturare spostamenti, uscite brevi e sopralluoghi lunghi: un diritto di chiamata o un minimo d'intervento evita gli interventi in perdita;</li>
  <li>non rivedere la tariffa ogni anno, mentre i costi salgono.</li>
</ul>

<h2>Domande frequenti</h2>
<h3>Devo dire al cliente la tariffa oraria?</h3>
<p>Per piccoli interventi e manutenzioni sì, insieme al minimo d'intervento. Per lavori più grandi il cliente preferisce un prezzo a corpo o a misura: la tariffa ti serve per calcolarlo, non per mostrarlo.</p>
<h3>La tariffa comprende l'IVA?</h3>
<p>No. La tariffa si calcola senza IVA; l'IVA si aggiunge in fattura con l'aliquota del lavoro, salvo il regime forfettario.</p>
<h3>Come faccio se i clienti dicono che costo troppo?</h3>
<p>Spiega cosa comprende il prezzo, con un preventivo chiaro voce per voce: un prezzo più alto e motivato convince più di uno basso e vago. Vedi <a href="/blog/come-vincere-piu-lavori/">come vincere più lavori</a>.</p>
`,
};
