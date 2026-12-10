-- PrevAI v2 — FUNNEL-1 da dove arriva chi si iscrive (riga 82, 2026-12-10).
-- Additiva e idempotente, da eseguire dopo la 0030. Nessun DROP, RENAME o cambio di tipo.
--
-- Esecuzione: bash scripts/prod-migrate.sh migrations/v2/0031_funnel1_attribuzione.sql
--
--   · attribuzione_iscrizioni — primo contatto (pagina d'ingresso, sito di provenienza,
--     UTM) salvato una volta per utente al primo accesso dopo l'iscrizione.
CREATE TABLE IF NOT EXISTS attribuzione_iscrizioni (
  user_id text PRIMARY KEY,
  pagina_ingresso text NOT NULL,
  provenienza text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  prima_visita_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
