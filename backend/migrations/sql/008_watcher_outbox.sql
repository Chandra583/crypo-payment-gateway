-- Up Migration
--
-- P2.T4.S1: what watcher-evm writes, in one Postgres transaction per scanned
-- range (02-lld §2.3: "outbox insert + cursor advance").
--
-- chain_recent_blocks: 04-lld §2.11 verbatim (registry row, DESIGN II.4.1
-- addendum), the 512-block reorg-detection ring of 02-lld §4.4. Deletable
-- (class D): the watcher trims the ring and rewinds it on a reorg in the same
-- transaction as the cursor (GD-91).
--
-- chain_events: the watcher outbox 02-lld §2.5 says carries the unique dedupe
-- index. It is not in the 04-lld §0 registry; operator ruling 2026-10-16 on
-- GD-69, option (a): a non-partitioned table (chain_txs cannot dedupe, its
-- unique index must include the partition key). Registry addition, recorded in
-- manifest.ts REGISTRY_ADDITIONS. Rows are §2.6 v1 events; ids share the
-- `evt_` space of 02-lld §2.6. A reorg marks the orphaned transfers
-- (orphaned_by = the reorg event), which takes them out of the unique index,
-- so a transaction re-included under the same key is recorded again rather
-- than silently dropped as a duplicate (GD-91). relayed_at stays NULL until
-- the BullMQ relay exists (later task).
CREATE TABLE chain_recent_blocks (                         -- reorg-detection ring, last 512 per chain (02-lld §4.4); ring trim = scheduled job
  chain       TEXT NOT NULL REFERENCES chains(id) ON DELETE RESTRICT,
  number      BIGINT NOT NULL,
  hash        TEXT NOT NULL,
  parent_hash TEXT NOT NULL,
  seen_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chain, number)
);

CREATE TABLE chain_events (
  id           TEXT PRIMARY KEY CHECK (id ~ '^evt_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  chain        TEXT NOT NULL REFERENCES chains(id) ON DELETE RESTRICT,
  kind         TEXT NOT NULL CHECK (kind IN ('transfer_detected','transfer_finality_update','reorg_detected','cursor_advanced')),
  dedupe_key   TEXT NOT NULL,
  block_number BIGINT,
  payload      JSONB NOT NULL,
  orphaned_by  TEXT REFERENCES chain_events(id) ON DELETE RESTRICT,
  observed_at  timestamptz NOT NULL DEFAULT now(),
  relayed_at   timestamptz,
  CONSTRAINT chain_events_payload_matches CHECK (jsonb_typeof(payload) = 'object' AND (payload->>'event_id') IS NOT DISTINCT FROM id AND (payload->>'kind') IS NOT DISTINCT FROM kind AND (payload->>'chain') IS NOT DISTINCT FROM chain AND (payload->>'dedupe_key') IS NOT DISTINCT FROM dedupe_key AND (block_number::text) IS NOT DISTINCT FROM (CASE WHEN kind = 'reorg_detected' THEN payload->'fork_point'->>'number' ELSE payload->'block'->>'number' END)),
  CONSTRAINT chain_events_transfer_has_block CHECK (kind <> 'transfer_detected' OR block_number IS NOT NULL),
  CONSTRAINT chain_events_only_transfers_orphan CHECK (orphaned_by IS NULL OR kind = 'transfer_detected')
);
CREATE UNIQUE INDEX chain_events_dedupe_uq ON chain_events (dedupe_key)
  WHERE kind = 'transfer_detected' AND orphaned_by IS NULL;
CREATE INDEX chain_events_block_ix ON chain_events (chain, block_number)
  WHERE kind = 'transfer_detected' AND orphaned_by IS NULL;
CREATE INDEX chain_events_unrelayed_ix ON chain_events (observed_at)
  WHERE relayed_at IS NULL;
-- An outbox row is the record of what was observed: app_rw may change only
-- the reorg mark (once, and only to a reorg_detected event on the same chain)
-- and the relay stamp (verifier V5; a column grant would do the first half,
-- but the gate keeps grants table-level).
CREATE FUNCTION chain_events_guard() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = public, pg_temp
AS $fn$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.chain IS DISTINCT FROM OLD.chain
     OR NEW.kind IS DISTINCT FROM OLD.kind OR NEW.dedupe_key IS DISTINCT FROM OLD.dedupe_key
     OR NEW.block_number IS DISTINCT FROM OLD.block_number OR NEW.payload IS DISTINCT FROM OLD.payload
     OR NEW.observed_at IS DISTINCT FROM OLD.observed_at THEN
    RAISE EXCEPTION 'chain_events: only orphaned_by and relayed_at may change (%)', OLD.id;
  END IF;
  IF NEW.orphaned_by IS DISTINCT FROM OLD.orphaned_by THEN
    IF OLD.orphaned_by IS NOT NULL THEN
      RAISE EXCEPTION 'chain_events: % is already orphaned', OLD.id;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM chain_events r
                    WHERE r.id = NEW.orphaned_by AND r.kind = 'reorg_detected' AND r.chain = NEW.chain) THEN
      RAISE EXCEPTION 'chain_events: % may only be orphaned by a reorg_detected event on its chain', OLD.id;
    END IF;
  END IF;
  RETURN NEW;
END
$fn$;
CREATE TRIGGER chain_events_guard BEFORE UPDATE ON chain_events
  FOR EACH ROW EXECUTE FUNCTION chain_events_guard();
COMMENT ON COLUMN chain_events.dedupe_key IS
  'Transfers: the frozen 02-lld §2.5 key, unique among rows no reorg has orphaned (exactly-once recording per canonical branch). Other kinds: their P-03 job id, not unique.';

GRANT SELECT, INSERT, UPDATE, DELETE ON chain_recent_blocks TO app_rw;
GRANT SELECT, INSERT, UPDATE ON chain_events TO app_rw;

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
DROP TABLE chain_events;
DROP TABLE chain_recent_blocks;
DROP FUNCTION chain_events_guard();
