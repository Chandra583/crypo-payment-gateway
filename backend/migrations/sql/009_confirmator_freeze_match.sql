-- Up Migration
--
-- P2.T6.S2: the confirmator's reorg-handling surface (02-lld §4.4/§4.6),
-- operator rulings 2026-11-17 on GD-94/95/96.
--
-- chain_cursors gains the durable chain freeze (GD-95): status CHECK
-- ('active','halted','frozen') (default 'active') + halt_reason (what froze
-- it: a reorg_detected event id or a vendor-divergence proof). The watcher's
-- in-memory halt latch (GD-91 (ix)) is the fast path; these columns are the
-- durable record that survives a restart. The confirmator promotes a reorg at
-- or below finalized, or a ring gap, to durable 'frozen'; resume is two-person
-- (two distinct audit_log actor ids for the chain's freeze). The invariant
-- finalized <= safe <= last_scanned is unchanged and stays enforced in code
-- (GD-77 (ii)). No money decision rides on a default here: 'active' is the
-- only initial state and every other value is an operator-set gate.
--
-- The status CHECK is expand-only (04-lld §7.4): the column is added, the
-- named CHECK is added NOT VALID (no lock on the one existing row per chain),
-- then validated.
--
-- manual_match: the 02-lld §4.6 ops-review queue for a stray/late/wrong-chain
-- deposit (a transfer that matches no live payment). It is not in the 04-lld
-- §0 registry; operator ruling 2026-11-17 on GD-96, option "data surface
-- now, UI in P5": a non-partitioned table, one open row per (chain, tx_ref),
-- written by the confirmator only as status 'open' (it never auto-credits,
-- §4.6); attach/dismiss is a two-person, audited P5 action. Registry addition,
-- recorded in manifest.ts REGISTRY_ADDITIONS; ids are a new `mmt_` space.
ALTER TABLE chain_cursors ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE chain_cursors ADD COLUMN halt_reason TEXT;
ALTER TABLE chain_cursors ADD CONSTRAINT chain_cursors_status_check CHECK (status IN ('active','halted','frozen')) NOT VALID;
ALTER TABLE chain_cursors VALIDATE CONSTRAINT chain_cursors_status_check;
CREATE TABLE manual_match (
  id            TEXT PRIMARY KEY CHECK (id ~ '^mmt_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  chain         TEXT NOT NULL REFERENCES chains(id) ON DELETE RESTRICT,
  address       TEXT NOT NULL,
  tx_ref        TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'open'
                CHECK (status IN ('open','attached','dismissed')),
  opened_at     timestamptz NOT NULL DEFAULT now(),
  resolved_at   timestamptz,
  resolved_by   TEXT,
  note          TEXT
);
-- At most one OPEN row per (chain, tx_ref): a stray is opened once; attach or
-- dismiss frees the slot so a later stray on the same transfer re-opens it.
CREATE UNIQUE INDEX manual_match_open_uq ON manual_match (chain, tx_ref) WHERE status = 'open';
COMMENT ON COLUMN manual_match.status IS 'open: written by the confirmator (02-lld §4.6, GD-96). attached/dismissed: set only by the two-person, audited P5 console action; S2 never writes them.';
GRANT SELECT, INSERT, UPDATE ON manual_match TO app_rw;

-- Down Migration
-- Whatever client runs this section, it refuses unless the database carries
-- the owner-set disposable marker (src/runner.ts DISPOSABLE_DATABASE_MARKER):
-- reverting is for local and CI databases only (04-lld §7.4).
DO $guard$
BEGIN
  -- Catalogs qualified: an unqualified name resolves pg_temp first, so a temp
  -- table called pg_database could otherwise fake the marker.
  IF coalesce(pg_catalog.shobj_description(
       (SELECT d.oid FROM pg_catalog.pg_database d WHERE d.datname = pg_catalog.current_database()),
       'pg_database'), '')
     <> 'gateway-disposable' THEN
    RAISE EXCEPTION 'refusing to revert: database % is not marked disposable', pg_catalog.current_database();
  END IF;
END
$guard$;
DROP TABLE manual_match;
ALTER TABLE chain_cursors DROP CONSTRAINT chain_cursors_status_check;
ALTER TABLE chain_cursors DROP COLUMN halt_reason;
ALTER TABLE chain_cursors DROP COLUMN status;
