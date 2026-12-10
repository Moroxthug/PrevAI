-- PrevAI v2 — FUNNEL-5 email di recupero (riga 86, 2026-12-10).
-- Additiva e idempotente, da eseguire dopo la 0033. Nessun DROP, RENAME o cambio di tipo.
--
-- Esecuzione: bash scripts/prod-migrate.sh migrations/v2/0034_funnel5_recupero.sql
--
--   · recupero_invii — quali email di recupero ha già ricevuto ogni utente
--     (sequenza + passo). La chiave primaria impedisce i doppi invii.
CREATE TABLE IF NOT EXISTS recupero_invii (
  user_id text NOT NULL,
  sequenza text NOT NULL,
  passo integer NOT NULL,
  inviato_at timestamptz NOT NULL DEFAULT now(),
  resend_id text,
  PRIMARY KEY (user_id, sequenza, passo)
);
ALTER TABLE recupero_invii ENABLE ROW LEVEL SECURITY;
