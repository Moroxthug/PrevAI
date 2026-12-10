-- PrevAI v2 — FUNNEL-2 richieste di preventivo dei clienti finali (riga 83, 2026-12-10).
-- Additiva e idempotente, da eseguire dopo la 0031. Nessun DROP, RENAME o cambio di tipo.
--
-- Esecuzione: bash scripts/prod-migrate.sh migrations/v2/0032_funnel2_richieste_clienti.sql
--
--   · richieste_clienti — la richiesta da /richiedi-preventivo/, con il consenso
--     all'inoltro (testo versionato), il token del link di cancellazione e la data
--     di cancellazione automatica (90 giorni). Vuota finché l'API resta chiusa (D27).
CREATE TABLE IF NOT EXISTS richieste_clienti (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lavoro text NOT NULL,
  provincia text NOT NULL,
  cap text,
  descrizione text NOT NULL,
  tempi text NOT NULL,
  nome text NOT NULL,
  email text NOT NULL,
  telefono text,
  consenso_inoltro boolean NOT NULL,
  consenso_versione text NOT NULL,
  consenso_at timestamptz NOT NULL DEFAULT now(),
  avvisami boolean NOT NULL DEFAULT false,
  stato text NOT NULL DEFAULT 'nuova',
  inoltrata_a jsonb NOT NULL DEFAULT '[]'::jsonb,
  pagina_origine text,
  token_cancella text NOT NULL,
  elimina_dopo timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS richieste_clienti_token_idx ON richieste_clienti (token_cancella);
CREATE INDEX IF NOT EXISTS richieste_clienti_zona_idx ON richieste_clienti (provincia, lavoro);
CREATE INDEX IF NOT EXISTS richieste_clienti_scadenza_idx ON richieste_clienti (elimina_dopo);

-- Dati personali di chi non ha un account: niente accesso dall'API pubblica di
-- Supabase (RLS accesa, nessuna policy). L'app usa il ruolo proprietario e non
-- ne è toccata. Stessa cosa per la tabella della 0031, creata senza.
ALTER TABLE richieste_clienti ENABLE ROW LEVEL SECURITY;
ALTER TABLE attribuzione_iscrizioni ENABLE ROW LEVEL SECURITY;
