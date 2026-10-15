-- Up Migration
--
-- P1.T5 wave 3: the double-entry ledger (D §2.7, §3.4). Append-only is enforced
-- three ways: app_rw holds SELECT and INSERT only, a row trigger rejects UPDATE
-- and DELETE from every role, and a statement trigger rejects TRUNCATE (the
-- owner keeps that privilege). Posting rules R1-R9 arrive with P1.T6 (GD-75).

CREATE TABLE ledger_accounts (
  id           TEXT PRIMARY KEY CHECK (id ~ '^acct_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  code         TEXT NOT NULL UNIQUE,                     -- structured key, §3.2 (e.g. 'ar.fees:mer_01…', 'gas_wallet:ethereum')
  type         TEXT NOT NULL CHECK (type IN ('asset','liability','revenue','expense','contra')),
  merchant_id  TEXT REFERENCES merchants(id) ON DELETE RESTRICT,  -- NULL for platform/chain accounts
  chain_id     TEXT REFERENCES chains(id) ON DELETE RESTRICT,     -- set for per-chain accounts
  currency_mode TEXT NOT NULL CHECK (currency_mode IN ('fiat_usd','crypto')),  -- an account holds ONE unit kind
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ledger_entries (
  id            TEXT PRIMARY KEY CHECK (id ~ '^led_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  txn_group_id  TEXT NOT NULL,                           -- ULID; all legs of one business posting share it
  account_id    TEXT NOT NULL REFERENCES ledger_accounts(id) ON DELETE RESTRICT,
  direction     TEXT NOT NULL CHECK (direction IN ('debit','credit')),
  -- exactly one of the two amount forms, matching the account's currency_mode:
  amount_minor  BIGINT CHECK (amount_minor > 0),         -- fiat legs (USD minor units)
  amount_base   NUMERIC(78,0) CHECK (amount_base > 0 AND amount_base <> 'NaN'),   -- crypto legs (base units); NaN sorts above 0 and NaN <> NaN is false, so it would pass > 0 and balance any group
  asset_id      TEXT REFERENCES assets(id) ON DELETE RESTRICT,  -- required with amount_base
  CONSTRAINT one_amount CHECK ((amount_minor IS NULL) <> (amount_base IS NULL)),
  CONSTRAINT crypto_needs_asset CHECK ((amount_base IS NULL) = (asset_id IS NULL)),
  event_type    TEXT NOT NULL,                           -- posting-rule id, §3.3 (e.g. 'overage_fee_accrued')
  source_type   TEXT NOT NULL, source_id TEXT NOT NULL,  -- e.g. ('payment','pay_…'), ('sweep','swp_…'), ('fee_invoice','finv_…')
  reversal_of   TEXT REFERENCES ledger_entries(id) ON DELETE RESTRICT,  -- reversal-not-update (§3.4)
  description   TEXT,
  posted_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ledger_entries_group_ix   ON ledger_entries (txn_group_id);
CREATE INDEX ledger_entries_account_ix ON ledger_entries (account_id, posted_at);
CREATE UNIQUE INDEX ledger_entries_once_uq ON ledger_entries (event_type, source_id, account_id, direction)
  WHERE reversal_of IS NULL;                              -- idempotency: a business event posts to an account once

-- ledger_accounts is insert-only: re-pointing an account that has postings
-- would move derived balances without writing a ledger row.
GRANT SELECT, INSERT ON ledger_accounts TO app_rw;
GRANT SELECT, INSERT ON ledger_entries TO app_rw;
-- Append-only enforcement (D §2.7 verbatim, plus the TRUNCATE trigger):
REVOKE UPDATE, DELETE, TRUNCATE ON ledger_entries FROM app_rw;   -- role-level
CREATE TRIGGER ledger_entries_immutable BEFORE UPDATE OR DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION raise_append_only();             -- belt + suspenders
CREATE TRIGGER ledger_entries_no_truncate BEFORE TRUNCATE ON ledger_entries
  FOR EACH STATEMENT EXECUTE FUNCTION raise_append_only();

-- Balance invariant (D §3.4 verbatim): per txn_group_id and per unit, debits
-- equal credits, checked at COMMIT.
CREATE OR REPLACE FUNCTION assert_group_balanced() RETURNS trigger AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM ledger_entries
    WHERE txn_group_id = NEW.txn_group_id
    GROUP BY COALESCE(asset_id,'USD')
    HAVING SUM(CASE direction WHEN 'debit'  THEN COALESCE(amount_minor, amount_base) ELSE 0 END)
        <> SUM(CASE direction WHEN 'credit' THEN COALESCE(amount_minor, amount_base) ELSE 0 END)
  ) THEN RAISE EXCEPTION 'unbalanced ledger group %', NEW.txn_group_id;
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER ledger_balance_chk AFTER INSERT ON ledger_entries
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_group_balanced();
-- GD-68 (ruled 2026-10-14): without this pin the check above reads whatever
-- `ledger_entries` the inserting session resolves first, and a temp table of
-- that name makes every group look balanced.
ALTER FUNCTION assert_group_balanced() SET search_path = public, pg_temp;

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
DROP TABLE ledger_entries;
DROP FUNCTION assert_group_balanced();
DROP TABLE ledger_accounts;
