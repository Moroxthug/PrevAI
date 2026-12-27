-- PrevAI v2 — il titolo dei preventivi nuovi è «Preventivo» (2026-12-27).
-- Additiva e idempotente, da eseguire dopo la 0037. Nessun DROP, RENAME o cambio di tipo,
-- e nessuna riga riscritta: cambia solo il valore predefinito della colonna.
--
-- Esecuzione: bash scripts/prod-migrate.sh migrations/v2/0038_titolo_preventivo.sql
-- Rieseguibile: impostare due volte lo stesso predefinito non cambia niente.
--
--   · quotes.titolo_preventivo_riga1 — il predefinito era «Analisi Economica e Computo Metrico
--     Prezzato», il titolo di fabbrica che il titolare ha tolto: un preventivo è un «Preventivo».
--     Il codice scrive già «Preventivo» su ogni preventivo nuovo; il predefinito serve ai pochi
--     percorsi che non nominano la colonna (l'importazione dei preventivi storici).
--   · I preventivi già salvati col titolo di ieri NON vengono toccati: l'app li legge «Preventivo»
--     (lib/config `currentQuoteTitle`, applicata dalla colonna in lib/db/src/schema/quotes.ts).
--     L'ordine con la pubblicazione è indifferente: codice vecchio e nuovo girano con entrambi i predefiniti.

ALTER TABLE quotes ALTER COLUMN titolo_preventivo_riga1 SET DEFAULT 'Preventivo';
