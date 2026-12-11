-- Append-only tables still reject UPDATE and DELETE, except a DELETE inside a transaction that
-- set hla.purge = 'on' (set_config(..., true), so it ends with the transaction). Only the
-- per-user "reset my data" path sets it; see resetAll in src/server/repos/data.server.ts.
CREATE OR REPLACE FUNCTION hla_reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('hla.purge', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'Table % is append-only (% rejected)', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'P0001', HINT = 'immutable';
END $$;
--> statement-breakpoint
-- Workers claim the oldest queued run across all owners (claimNextRun).
CREATE INDEX IF NOT EXISTS match_runs_queued_idx ON match_runs (created_at, id) WHERE status = 'queued';
