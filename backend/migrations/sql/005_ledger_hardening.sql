-- Up Migration
--
-- P1.T6: ledger hardening ruled by the operator on 2026-10-14 (GD-75 iii, v).
-- Expand-only: an index, a CHECK added NOT VALID then validated, and an
-- insert trigger. No column changes, no data rewrites.
--
-- One transaction on purpose: wherever 005 first applies, ledger_entries is
-- empty (nothing posts before P1.T6), so the index build and the VALIDATE
-- take their locks on no rows. A later change to a populated money table
-- splits NOT VALID and VALIDATE across two migrations and builds indexes
-- CONCURRENTLY outside a transaction (RULES.md §6.9; 04-lld §7.4).

-- GD-75 (iii): a leg can be reversed at most once. ledger_entries_once_uq
-- deliberately excludes reversal rows, so without this a second R9 reversal
-- of the same leg committed (pinned by a P1.T5 characterisation test).
CREATE UNIQUE INDEX ledger_entries_reversal_once_uq ON ledger_entries (reversal_of)
  WHERE reversal_of IS NOT NULL;

-- GD-75 (v): event_type is one of the 04-lld §3.3 posting-rule names, the
-- same list as @gateway/shared LEDGER_EVENT_TYPES. No "misc" postings (§3.4 inv. 3).
ALTER TABLE ledger_entries ADD CONSTRAINT ledger_entries_event_type_check CHECK (event_type IN (
  'subscription_charge','overage_fee_accrued','value_cap_fee_accrued',
  'gas_spent','gas_rebill_accrued','gas_wallet_funded',
  'fee_invoice_settled_stripe','fee_invoice_settled_stablecoin',
  'credit_topup','credit_consumed','receivable_written_off',
  'adjustment','entry_reversed')) NOT VALID;
ALTER TABLE ledger_entries VALIDATE CONSTRAINT ledger_entries_event_type_check;

-- GD-75 (v): a leg's amount form matches its account (04-lld §2.7: "exactly
-- one of the two amount forms, matching the account's currency_mode"), and a
-- crypto leg's asset lives on the account's chain.
CREATE FUNCTION assert_leg_matches_account() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = public, pg_temp
AS $fn$
DECLARE
  account_mode text;
  account_chain text;
  asset_chain text;
BEGIN
  SELECT currency_mode, chain_id INTO account_mode, account_chain
    FROM ledger_accounts WHERE id = NEW.account_id;
  IF account_mode = 'fiat_usd' THEN
    IF NEW.amount_minor IS NULL OR NEW.amount_base IS NOT NULL THEN
      RAISE EXCEPTION 'ledger leg %: a fiat_usd account takes amount_minor only', NEW.id;
    END IF;
  ELSIF account_mode = 'crypto' THEN
    IF NEW.amount_base IS NULL OR NEW.amount_minor IS NOT NULL THEN
      RAISE EXCEPTION 'ledger leg %: a crypto account takes amount_base only', NEW.id;
    END IF;
    SELECT chain_id INTO asset_chain FROM assets WHERE id = NEW.asset_id;
    IF account_chain IS NULL OR asset_chain IS DISTINCT FROM account_chain THEN
      RAISE EXCEPTION 'ledger leg %: asset % is not on the account''s chain %',
        NEW.id, NEW.asset_id, account_chain;
    END IF;
  ELSE
    RAISE EXCEPTION 'ledger leg %: account % not found', NEW.id, NEW.account_id;
  END IF;
  RETURN NEW;
END
$fn$;
CREATE TRIGGER ledger_entries_leg_matches_account BEFORE INSERT ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION assert_leg_matches_account();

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
DROP TRIGGER ledger_entries_leg_matches_account ON ledger_entries;
DROP FUNCTION assert_leg_matches_account();
ALTER TABLE ledger_entries DROP CONSTRAINT ledger_entries_event_type_check;
DROP INDEX ledger_entries_reversal_once_uq;
