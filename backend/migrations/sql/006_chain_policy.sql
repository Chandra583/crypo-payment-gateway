-- Up Migration
--
-- P1.T5.S3: chain_policy, 04-lld §2.11 (P-07), the per-chain and per-asset
-- limits the chain LLD reads: dust floors (02-lld §4.2 detection and the
-- over-tolerance), min-sweep and fee-ratio gates (§6.3), and the high-value
-- tier (§4.1). The table ships empty: its values come from the reviewed
-- catalog (P1.T8, GD-10). Operator rulings 2026-10-15 (GD-81):
--   - a chain-wide row (asset_id NULL) is in the native coin's base units and
--     applies to the native coin only; every token needs its own row;
--   - app_rw reads it and nothing more (class R): values are loaded by the
--     owner, and an admin edit path waits for its own role (GD-67);
--   - range CHECKs (NaN excluded, as in the ledger) and an asset that must be
--     on the row's chain, through a composite key on assets.
-- An asset's (id, chain_id) pair is unique already, since id is; the index
-- only gives the composite foreign key a target. Expand-only, and one
-- transaction is fine: assets is a small catalog table.
CREATE UNIQUE INDEX assets_id_chain_uq ON assets (id, chain_id);

-- P-07 (pinned): chain-policy config — DDL owned by D, values referenced by B's §4/§6 (dust floors, min-sweep, fee-ratio caps, high-value tiers)
CREATE TABLE chain_policy (
  chain_id   TEXT NOT NULL REFERENCES chains(id) ON DELETE RESTRICT,
  asset_id   TEXT REFERENCES assets(id) ON DELETE RESTRICT,                   -- NULL = chain-wide default; an asset row overrides it
  dust_floor_base_units NUMERIC(78,0) NOT NULL CHECK (dust_floor_base_units >= 0 AND dust_floor_base_units <> 'NaN'),
  min_sweep_usd_minor   BIGINT CHECK (min_sweep_usd_minor >= 0),
  fee_cap_ratio_bps     INT CHECK (fee_cap_ratio_bps BETWEEN 0 AND 10000),
  high_value_tier_usd_minor BIGINT CHECK (high_value_tier_usd_minor > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chain_policy_asset_on_chain_fkey FOREIGN KEY (asset_id, chain_id) REFERENCES assets(id, chain_id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX chain_policy_scope_uq ON chain_policy (chain_id, COALESCE(asset_id, '*'));
COMMENT ON COLUMN chain_policy.dust_floor_base_units IS
  'Base units of the row''s asset; on a chain-wide row (asset_id NULL), of the chain''s native coin, and it applies to that coin only. An asset row overrides the chain-wide row, the native coin''s own row included. A token without its own row is unconfigured: readers refuse it, never fall back (operator ruling 2026-10-15, GD-81).';

CREATE TRIGGER chain_policy_set_updated_at BEFORE UPDATE ON chain_policy
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

GRANT SELECT ON chain_policy TO app_rw;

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
DROP TABLE chain_policy;
DROP INDEX assets_id_chain_uq;
