-- PrevAI v2 — DATI-1 cattura dei prezzi (riga 89, 2026-12-19).
-- Additiva e idempotente, da eseguire dopo la 0036. Nessun DROP, RENAME o cambio di tipo.
--
-- Finché non viene eseguita il codice nuovo NON gira: le query sui preventivi nominano
-- quotes.job_city. Eseguirla prima di pubblicare.
--
-- Esecuzione: bash scripts/prod-migrate.sh migrations/v2/0037_dati1_cattura_prezzi.sql
-- Rieseguibile: ogni statement è IF NOT EXISTS.
--
--   · quotes.job_city — il comune dove si fa il lavoro, quando l'impresa lo scrive
--     («Dove si fa il lavoro?»). La provincia resta in quotes.province.
--   · quote_ai_originals — voci e prezzi così come li ha proposti il sistema (l'IA, il
--     documento caricato dall'impresa o la stima fissa), prima di ogni modifica. Una riga
--     per generazione: senza, un prezzo scritto dall'impresa non si distingue da uno
--     proposto dall'IA, perché la modifica sovrascrive quotes.capitoli.
--   · price_observations — per ogni preventivo arrivato al cliente, una riga per voce:
--     prezzo finale, da dove viene (origin: manuale, dettato, ai_corretta, ai, listino,
--     documento, import, sconosciuta), luogo, fascia d'importo, esito. Dato derivato:
--     si riscrive da capo a ogni cambio di stato. Resta dell'impresa che l'ha scritto
--     (user_id): nessun'altra impresa lo legge finché non lo decide D30 (DATI-2).
ALTER TABLE quotes ADD COLUMN IF NOT EXISTS job_city text;

CREATE TABLE IF NOT EXISTS quote_ai_originals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  kind text NOT NULL,
  channel text,
  model text,
  context jsonb,
  capitoli jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS quote_ai_originals_quote_idx ON quote_ai_originals (quote_id, created_at);
CREATE INDEX IF NOT EXISTS quote_ai_originals_user_idx ON quote_ai_originals (user_id);
ALTER TABLE quote_ai_originals ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS price_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  chapter_index integer NOT NULL,
  line_index integer NOT NULL,
  chapter_title text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  unit text NOT NULL DEFAULT '',
  unit_raw text NOT NULL DEFAULT '',
  quantity numeric(14, 3) NOT NULL DEFAULT 0,
  unit_price numeric(14, 4) NOT NULL,
  origin text NOT NULL,
  proposed_unit_price numeric(14, 4),
  outcome text NOT NULL,
  province text,
  city text,
  region text,
  place_source text,
  quote_subtotal numeric(14, 2) NOT NULL DEFAULT 0,
  size_band text NOT NULL,
  channel text,
  quote_created_at timestamptz NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS price_observations_line_idx ON price_observations (quote_id, chapter_index, line_index);
CREATE INDEX IF NOT EXISTS price_observations_user_idx ON price_observations (user_id);
CREATE INDEX IF NOT EXISTS price_observations_zone_idx ON price_observations (province, unit);
ALTER TABLE price_observations ENABLE ROW LEVEL SECURITY;
