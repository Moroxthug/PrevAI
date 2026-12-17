-- PrevAI v2 — WIDGET-1, bonus statali 2026 (riga 71, 2026-12-17).
-- Solo dati, idempotente: aggiorna le 4 righe statali del catalogo incentivi.
--
-- Esecuzione: bash scripts/prod-migrate.sh migrations/v2/0036_widget1_bonus_statali_2026.sql
--
-- Controllate sulle schede dell'Agenzia delle Entrate (legge di bilancio 2026,
-- n. 199/2025): ristrutturazione ed ecobonus 50 % sulla prima casa del
-- proprietario, 36 % negli altri casi, fino al 2026; dal 2027 36 % e 30 %.
-- Il bonus barriere 75 % è finito il 31/12/2025. Il Conto Termico 3.0 del GSE
-- arriva fino al 65 % secondo l'intervento: il tetto di 15.000 € era inventato.
-- I codici restano quelli storici (il codice li cerca per codice).
UPDATE incentives_catalog SET
  titolo = 'Bonus ristrutturazione',
  descrizione = 'Detrazione IRPEF in 10 rate annuali: nel 2026 il 50% sulla prima casa del proprietario (o di chi ha un diritto reale), il 36% negli altri casi, su una spesa massima di 96.000 € per abitazione. Dal 2027: 36% e 30%. Comprende i lavori per le barriere architettoniche.',
  percentuale_massima = 50.00, massimale_spesa = 96000.00, massimale_contributo = 48000.00,
  fonte_ufficiale_url = 'https://www.agenziaentrate.gov.it/portale/aree-tematiche/casa/agevolazioni/agevolazioni-per-le-ristrutturazioni-edilizie',
  stato = 'active', scadenza = NULL, last_checked_at = now(), updated_at = now()
WHERE codice = 'BONUS_CASA_50' AND user_id IS NULL;

UPDATE incentives_catalog SET
  titolo = 'Ecobonus (riqualificazione energetica)',
  descrizione = 'Detrazione in 10 rate annuali per i lavori che migliorano l''efficienza energetica (infissi, cappotto, caldaie, pompe di calore, solare termico): nel 2026 il 50% sulla prima casa del proprietario, il 36% negli altri casi; la spesa massima cambia secondo l''intervento. Dal 2027: 36% e 30%.',
  percentuale_massima = 50.00, massimale_spesa = NULL, massimale_contributo = NULL,
  fonte_ufficiale_url = 'https://www.agenziaentrate.gov.it/portale/aree-tematiche/casa/agevolazioni/agevolazioni-risparmio-energetico',
  stato = 'active', scadenza = NULL, last_checked_at = now(), updated_at = now()
WHERE codice = 'ECOBONUS_65' AND user_id IS NULL;

UPDATE incentives_catalog SET
  titolo = 'Conto Termico 3.0 (GSE)',
  descrizione = 'Contributo diretto del GSE, pagato dopo i lavori, fino al 65% della spesa ammissibile secondo il tipo di intervento (pompe di calore, solare termico, scaldacqua a pompa di calore, biomassa). Si chiede sul Portaltermico.',
  percentuale_massima = 65.00, massimale_spesa = NULL, massimale_contributo = NULL,
  fonte_ufficiale_url = 'https://www.gse.it',
  last_checked_at = now(), updated_at = now()
WHERE codice = 'CONTO_TERMICO_30' AND user_id IS NULL;

UPDATE incentives_catalog SET
  descrizione = 'Finito il 31/12/2025: dal 2026 i lavori per le barriere architettoniche rientrano nel bonus ristrutturazione.',
  stato = 'closed', scadenza = '2025-12-31 23:59:59+01', last_checked_at = now(), updated_at = now()
WHERE codice = 'BARRIERE_75' AND user_id IS NULL;
