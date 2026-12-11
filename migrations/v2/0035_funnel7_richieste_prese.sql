-- PrevAI v2 — FUNNEL-7 la richiesta si prende (riga 88, 2026-12-10).
-- Additiva e idempotente, da eseguire dopo la 0034. Nessun DROP, RENAME o cambio di tipo.
--
-- Esecuzione: bash scripts/prod-migrate.sh migrations/v2/0035_funnel7_richieste_prese.sql
--
--   · richieste_clienti — esclusiva Su misura (priorita_fino), richiesta tenuta
--     durante il pagamento (riservata_da/fino), l'impresa che l'ha presa (presa_da/at).
--     Stati nuovi "aperta" e "presa" (la colonna stato è testo, nessun vincolo da cambiare).
--   · richieste_acquisti — i pagamenti da 5 € per prendere una richiesta.
ALTER TABLE richieste_clienti ADD COLUMN IF NOT EXISTS priorita_fino timestamptz;
ALTER TABLE richieste_clienti ADD COLUMN IF NOT EXISTS riservata_da text;
ALTER TABLE richieste_clienti ADD COLUMN IF NOT EXISTS riservata_fino timestamptz;
ALTER TABLE richieste_clienti ADD COLUMN IF NOT EXISTS presa_da text;
ALTER TABLE richieste_clienti ADD COLUMN IF NOT EXISTS presa_at timestamptz;
CREATE INDEX IF NOT EXISTS richieste_clienti_stato_idx ON richieste_clienti (stato, provincia, lavoro);

CREATE TABLE IF NOT EXISTS richieste_acquisti (
  stripe_session_id text PRIMARY KEY,
  richiesta_id uuid NOT NULL,
  user_id text NOT NULL,
  importo_cents integer NOT NULL,
  esito text NOT NULL,
  rimborso_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS richieste_acquisti_user_idx ON richieste_acquisti (user_id);
ALTER TABLE richieste_acquisti ENABLE ROW LEVEL SECURITY;
