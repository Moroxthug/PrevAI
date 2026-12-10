-- PrevAI v2 — FUNNEL-3 imprese che ricevono le richieste dei clienti (riga 84, 2026-12-10).
-- Additiva e idempotente, da eseguire dopo la 0032. Nessun DROP, RENAME o cambio di tipo.
--
-- Esecuzione: bash scripts/prod-migrate.sh migrations/v2/0033_funnel3_richieste_imprese.sql
--
--   · richieste_imprese — interruttore "Ricevi richieste", mestieri e province
--     dell'impresa, data dell'ultima richiesta (rotazione equa).
--   · richieste_clienti.avvisato_at — quando abbiamo scritto al cliente che la
--     sua richiesta è partita (anche più tardi, se all'inizio nessuno copriva la zona).
--   · leads.source / consent_source sono testo senza vincolo: il nuovo valore
--     "richiesta_prevai" non chiede modifiche.
CREATE TABLE IF NOT EXISTS richieste_imprese (
  user_id text PRIMARY KEY,
  attive boolean NOT NULL DEFAULT false,
  mestieri jsonb NOT NULL DEFAULT '[]'::jsonb,
  province jsonb NOT NULL DEFAULT '[]'::jsonb,
  ultima_richiesta_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS richieste_imprese_attive_idx ON richieste_imprese (attive);
ALTER TABLE richieste_imprese ENABLE ROW LEVEL SECURITY;

ALTER TABLE richieste_clienti ADD COLUMN IF NOT EXISTS avvisato_at timestamptz;
