-- Up Migration
--
-- P1.T5 wave 2: money-in core, treasury and the chain cursor (D §2.3, §2.9,
-- §2.10, §2.11). payout_destinations ships here because every sweep FKs it
-- (D §0, moved 2026-10-05). Differences from D: src/check/manifest.ts DEVIATIONS.

-- D §2.9 Money-in documents and destinations
CREATE TABLE payment_links (                               -- object shape mirrors 03-lld §2.2 verbatim
  id           TEXT PRIMARY KEY CHECK (id ~ '^link_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  merchant_id  TEXT NOT NULL REFERENCES merchants(id) ON DELETE RESTRICT,
  app_id       TEXT NOT NULL REFERENCES apps(id) ON DELETE RESTRICT,
  active       BOOLEAN NOT NULL DEFAULT true,              -- deactivate stops new payments; in-flight finish (03-lld §2.2)
  amount_type  TEXT NOT NULL CHECK (amount_type IN ('fixed','open')),
  fiat_amount_minor BIGINT CHECK (fiat_amount_minor > 0),  -- NULL iff amount_type='open'
  fiat_currency CHAR(3),
  min_amount_minor BIGINT,                                 -- open-mode bounds
  max_amount_minor BIGINT,
  description  TEXT,
  reusable     BOOLEAN NOT NULL DEFAULT true,
  max_uses     INTEGER,                                    -- NULL = unlimited
  uses         INTEGER NOT NULL DEFAULT 0,
  expires_at   timestamptz,
  metadata     JSONB NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fixed_has_amount CHECK ((amount_type = 'fixed') = (fiat_amount_minor IS NOT NULL))
);

CREATE TABLE invoices (                                    -- merchant-issued B2B documents (03-lld §2.3); documentary — payment states stay the money truth
  id           TEXT PRIMARY KEY CHECK (id ~ '^inv_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  merchant_id  TEXT NOT NULL REFERENCES merchants(id) ON DELETE RESTRICT,
  app_id       TEXT NOT NULL REFERENCES apps(id) ON DELETE RESTRICT,
  number       TEXT NOT NULL,                              -- 'INV-{YYYY}-{6-digit per-merchant sequence}' (P-09 ⚠ verify at implementation)
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','open','paid','void')),
                                                           -- API-level past_due is DERIVED: status='open' AND due_date elapsed (03-lld §2.3), never stored
  fiat_currency CHAR(3) NOT NULL,
  subtotal_minor BIGINT NOT NULL DEFAULT 0 CHECK (subtotal_minor >= 0),
  amount_total_minor BIGINT NOT NULL DEFAULT 0 CHECK (amount_total_minor >= 0),
  due_date     timestamptz,
  finalized_at timestamptz,                                -- freeze point: amounts immutable + URL minted (03-lld §2.3)
  email_deliver BOOLEAN NOT NULL DEFAULT false,
  email_to     TEXT,
  email_cc     TEXT[] NOT NULL DEFAULT '{}',
  reminders_enabled BOOLEAN NOT NULL DEFAULT false,
  reminder_schedule TEXT[] NOT NULL DEFAULT '{-3d,0d,+3d}',-- relative to due_date (03-lld §2.3)
  memo         TEXT,
  metadata     JSONB NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (merchant_id, number)
);

CREATE TABLE payout_destinations (                         -- MVP + sweep-critical (§0). Lifecycle owned by LLD-E §3.5; signer re-reads the live row at sign time (02-lld §9.5a-3). NO public-API surface (05-lld §4.3).
  id            TEXT PRIMARY KEY CHECK (id ~ '^dest_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  merchant_id   TEXT NOT NULL REFERENCES merchants(id) ON DELETE RESTRICT,
  chain_family  TEXT NOT NULL CHECK (chain_family IN ('evm','tron')),
  chain_id      TEXT REFERENCES chains(id) ON DELETE RESTRICT,  -- optional narrowing to one chain; NULL = whole family (binding scope per 05-lld §5.3)
  asset_id      TEXT REFERENCES assets(id) ON DELETE RESTRICT,  -- per-asset binding; NULL = all assets of the scope
  address       TEXT NOT NULL,
  label         TEXT,
  status        TEXT NOT NULL DEFAULT 'pending_activation' CHECK (status IN ('pending_activation','active','disabled')),
  activation_delay_until timestamptz,                      -- the 24 h cooling-off window after step-up registration (CR-06; LLD-E §3.5) before sweeps/payouts may target it; signer re-checks (LLD-B). First-binding-before-first-live-payment exception is evaluated server-side + audited.
  verified_at   timestamptz,
  step_up_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  step_up_method TEXT,                                     -- 'totp' at MVP (passkeys phase-2)
  step_up_at    timestamptz,
  added_by      TEXT REFERENCES users(id) ON DELETE RESTRICT,
  disabled_at   timestamptz,
  replaced_by   TEXT REFERENCES payout_destinations(id) ON DELETE RESTRICT,  -- replace = add-new + auto-disable old at activation (05-lld §3.5 note 5)
  first_used_at timestamptz,                               -- first-use notice marker (05-lld §3.5)
  last_swept_at timestamptz,                               -- 05-lld §5.3 row display
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payout_destinations_active_ix ON payout_destinations (merchant_id, chain_family, asset_id) WHERE status = 'active';

-- D §2.10 Treasury
CREATE TABLE gas_wallets (                                 -- per-chain operator float wallets (charter §2.1); keys live in signer, never here
  id         TEXT PRIMARY KEY CHECK (id ~ '^gw_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  chain_id   TEXT NOT NULL REFERENCES chains(id) ON DELETE RESTRICT,
  address    TEXT NOT NULL,
  plane      TEXT NOT NULL,                                -- signer operator plane key (02-lld §9.3), e.g. 'evm-operator'
  derivation_index BIGINT,
  status     TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','retiring','retired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (chain_id, address)
);

-- D §2.3 Money-in core. payments and deposit_addresses reference each other, so
-- payments is created first and its deposit_address_id FK is added after
-- deposit_addresses exists (DEVIATIONS: payments.deposit_address_id).
CREATE TABLE payments (
  id              TEXT PRIMARY KEY CHECK (id ~ '^pay_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  merchant_id     TEXT NOT NULL REFERENCES merchants(id) ON DELETE RESTRICT,
  app_id          TEXT NOT NULL REFERENCES apps(id) ON DELETE RESTRICT,
  payment_link_id TEXT REFERENCES payment_links(id) ON DELETE RESTRICT,
  invoice_id      TEXT REFERENCES invoices(id) ON DELETE RESTRICT,
  state           TEXT NOT NULL DEFAULT 'created' CHECK (state IN
    ('created','pending','detected','confirming','confirmed',
     'energy_provisioning','sweeping','settled',
     'underpaid','overpaid','expired','failed')),       -- charter §2.7 verbatim; energy_provisioning TRON-only (app-level guard)
  -- quote (pricing service, LLD-C §quotes):
  fiat_amount_minor   BIGINT NOT NULL CHECK (fiat_amount_minor > 0),
  fiat_currency       CHAR(3) NOT NULL,
  asset_id            TEXT NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  asset_amount_due    NUMERIC(78,0) NOT NULL,            -- base units at quote rate
  quote_rate          NUMERIC(38,18) NOT NULL,           -- display/record only; never used for arithmetic on amounts
  quote_expires_at    timestamptz NOT NULL,
  -- receipts:
  asset_amount_received NUMERIC(78,0) NOT NULL DEFAULT 0,
  underpay_tolerance_bp SMALLINT NOT NULL DEFAULT 0,
  overpay_tolerance_bp  SMALLINT NOT NULL DEFAULT 0,      -- both per-app knobs copied at create (03-lld §2.1; CR-16 defaults)
  deposit_address_id  TEXT,                               -- FK added below, after deposit_addresses
  -- payer-facing contract columns (03-lld §2.1/§5 set):
  expires_at          timestamptz NOT NULL,               -- payment-window hard boundary (quote_expires_at is only the quote TTL)
  payer_email         TEXT,                               -- optional payer contact (invoice/receipt delivery)
  description         TEXT,                               -- merchant free text shown on checkout
  success_url         TEXT,
  cancel_url          TEXT,                               -- post-payment redirects (03-lld §5.4)
  expiry_reason       TEXT CHECK (expiry_reason IN ('window_elapsed','canceled')),  -- literals per 03-lld §2.1
  failure_reason      TEXT,                               -- populated on state failed
  underpaid_accepted  BOOLEAN NOT NULL DEFAULT false,     -- /resolve accept_partial outcome (03-lld §2.1)
  refund_address      TEXT,                               -- overpayment refund destination captured at checkout (03-lld §5.4)
  settled_at          timestamptz,                       -- METERING POINT (charter §2.12): set exactly once when state→settled
  usd_value_minor     BIGINT,                            -- USD snapshot at settlement for value-cap + overage math (§4.6)
  metadata            JSONB NOT NULL DEFAULT '{}',
  idempotency_key     TEXT,                              -- from API Idempotency-Key (charter §2.10)
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX payments_app_idem_uq ON payments (app_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;                     -- idempotent create (charter §2.10)
CREATE INDEX payments_merchant_created_ix ON payments (merchant_id, created_at DESC);
CREATE INDEX payments_hot_states_ix ON payments (state, expires_at)
  WHERE state IN ('created','pending','detected','confirming','confirmed','energy_provisioning','sweeping');
                                                          -- partial: expiry scanner + workers touch only non-terminal rows
CREATE INDEX payments_rollup_ix ON payments (merchant_id, settled_at) WHERE settled_at IS NOT NULL;  -- hourly rollup scan (§4.4)
COMMENT ON COLUMN payments.usd_value_minor IS
  'USD minor units at settlement quote; frozen input to overage/value-cap posting rules so re-runs are deterministic.';

CREATE TABLE deposit_addresses (
  id             TEXT PRIMARY KEY CHECK (id ~ '^addr_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  chain_family   TEXT NOT NULL CHECK (chain_family IN ('evm','tron')),
  address        TEXT NOT NULL,
  derivation_path TEXT NOT NULL,                         -- e.g. m/44'/60'/0'/0/123456; key custody in signer (LLD-B)
  derivation_index BIGINT NOT NULL,
  merchant_id    TEXT REFERENCES merchants(id) ON DELETE RESTRICT,  -- set on assignment; reuse never crosses merchants (charter §2.3)
  purpose        TEXT NOT NULL DEFAULT 'payment' CHECK (purpose IN ('payment','fee_invoice')),  -- per-invoice stablecoin collection reuses this machinery (§2.12)
  status         TEXT NOT NULL DEFAULT 'fresh' CHECK (status IN ('fresh','assigned','observed','retired','quarantined')),
  assigned_payment_id TEXT REFERENCES payments(id) ON DELETE RESTRICT,
  cooldown_until timestamptz,                            -- reuse policy timer (LLD-B owns values)
  -- CR-19 watch-tier columns (DESIGN II.4.2 note 2):
  watch_status   TEXT NOT NULL DEFAULT 'active' CHECK (watch_status IN ('active','grace','dormant')),
  watch_from_block BIGINT,                               -- mini-backfill anchor on late activation (LLD-B §2.4)
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX deposit_addresses_addr_uq ON deposit_addresses (chain_family, address);
CREATE UNIQUE INDEX deposit_addresses_deriv_uq ON deposit_addresses (chain_family, derivation_index);
CREATE INDEX deposit_addresses_watchset_ix ON deposit_addresses (chain_family, status)
  WHERE status IN ('assigned','observed');               -- watcher hot set (LLD-B watch-set load)
CREATE INDEX deposit_addresses_watchtier_ix ON deposit_addresses (chain_family, watch_status)
  WHERE watch_status IN ('active','grace');              -- CR-19 tiered watch-set

ALTER TABLE payments ADD CONSTRAINT payments_deposit_address_id_fkey
  FOREIGN KEY (deposit_address_id) REFERENCES deposit_addresses(id) ON DELETE RESTRICT;

-- D §2.10 Treasury legs (sweep_id stays a soft FK: sweeps FKs these rows)
CREATE TABLE gas_topups (                                  -- native-coin fronting legs pre-sweep (charter §2.1); cost basis for R3
  id          TEXT PRIMARY KEY CHECK (id ~ '^gt_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  gas_wallet_id TEXT NOT NULL REFERENCES gas_wallets(id) ON DELETE RESTRICT,
  sweep_id    TEXT,                                        -- soft FK → sweeps
  deposit_address_id TEXT NOT NULL REFERENCES deposit_addresses(id) ON DELETE RESTRICT,
  amount_native NUMERIC(78,0) NOT NULL,
  txid        TEXT,
  chain_tx_id TEXT,                                        -- soft FK → chain_txs
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','broadcast','confirmed','failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz
);

CREATE TABLE energy_operations (                           -- TRON stake/delegate/burn trail behind energy_provisioning (charter §2.7)
  id         TEXT PRIMARY KEY CHECK (id ~ '^en_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  gas_wallet_id TEXT NOT NULL REFERENCES gas_wallets(id) ON DELETE RESTRICT,
  sweep_id   TEXT,                                         -- soft FK → sweeps
  kind       TEXT NOT NULL CHECK (kind IN ('stake','unstake','delegate','undelegate','burn_fallback')),
  trx_amount NUMERIC(78,0),
  energy_amount BIGINT,
  target_address TEXT,                                     -- platform deposit address only (02-lld §9.5b guard)
  txid       TEXT,
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','broadcast','confirmed','failed')),
  approval_ref TEXT,                                       -- dcr_ id for stake/unstake (dual control, 02-lld §9.5b / 05-lld §6.4)
  created_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz
);

CREATE TABLE sweeps (
  id             TEXT PRIMARY KEY CHECK (id ~ '^swp_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  payment_id     TEXT NOT NULL UNIQUE REFERENCES payments(id) ON DELETE RESTRICT,
  merchant_id    TEXT NOT NULL REFERENCES merchants(id) ON DELETE RESTRICT,
  chain_id       TEXT NOT NULL REFERENCES chains(id) ON DELETE RESTRICT,
  from_deposit_address_id TEXT NOT NULL REFERENCES deposit_addresses(id) ON DELETE RESTRICT,
  to_payout_destination_id TEXT NOT NULL REFERENCES payout_destinations(id) ON DELETE RESTRICT,  -- registered, step-up-verified address (charter §2.6 signer policy)
  state          TEXT NOT NULL DEFAULT 'sw_eligible' CHECK (state IN
    ('sw_eligible','sw_deferred','sw_funding_check',
     'sw_energy_delegating','sw_energy_ready',
     'sw_gas_topup_signing','sw_gas_topup_broadcast','sw_gas_topup_confirming','sw_bump_topup',
     'sw_sweep_signing','sw_sweep_broadcast','sw_sweep_confirming','sw_bump_sweep','sw_rebuild',
     'sw_swept','sw_undelegate','sw_failed_operator')),
    -- CR-04: 02-lld §6.2 job-state vocabulary verbatim (B owns semantics, D owns table/naming)
  attempts       SMALLINT NOT NULL DEFAULT 0,              -- CR-04: max 5 attempts → sw_failed_operator
  bumps          SMALLINT NOT NULL DEFAULT 0,              -- EVM fee bumps, ≤3 per leg (02-lld §6.5)
  last_error     TEXT,
  sweep_chain_tx_id TEXT,                                  -- soft FK → chain_txs
  gas_topup_id   TEXT REFERENCES gas_topups(id) ON DELETE RESTRICT,
  energy_operation_id TEXT REFERENCES energy_operations(id) ON DELETE RESTRICT,
  gas_cost_native NUMERIC(78,0),                           -- total fronted cost (topup + sweep leg fees)
  gas_cost_usd_minor BIGINT,                               -- USD quote snapshot at spend → §3.3 R3
  created_at timestamptz NOT NULL DEFAULT now(),
  swept_at   timestamptz
);
CREATE INDEX sweeps_active_ix ON sweeps (state) WHERE state <> 'sw_swept';
  -- sw_failed_operator stays in the active set deliberately: it is an ops queue, never auto-abandoned (02-lld §6.2 note 3)

-- D §2.3 chain observations: monthly range partitions, window pre-created below.
CREATE TABLE chain_txs (                                  -- PARTITION BY RANGE (observed_at), monthly (§2.9)
  id            TEXT NOT NULL CHECK (id ~ '^tx_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  chain_id      TEXT NOT NULL REFERENCES chains(id) ON DELETE RESTRICT,
  txid          TEXT NOT NULL,
  log_index     INTEGER NOT NULL DEFAULT -1,             -- -1 = native transfer; else token Transfer log index
  direction     TEXT NOT NULL CHECK (direction IN ('in','out')),
  purpose       TEXT NOT NULL CHECK (purpose IN ('deposit','sweep','gas_topup','payout','energy','fee_invoice_payment','other')),
  asset_id      TEXT NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  amount        NUMERIC(78,0) NOT NULL,
  from_address  TEXT NOT NULL,
  to_address    TEXT NOT NULL,
  deposit_address_id TEXT,                                -- soft FK (partitioned table; app-enforced)
  payment_id    TEXT,
  block_number  BIGINT,
  block_hash    TEXT,
  status        TEXT NOT NULL DEFAULT 'seen' CHECK (status IN ('seen','confirming','final','orphaned','replaced')),
  confirmations INTEGER NOT NULL DEFAULT 0,
  fee_native    NUMERIC(78,0),                            -- actual gas/energy burned (basis for re-bill, §3.3 R3)
  observed_at   timestamptz NOT NULL DEFAULT now(),
  finalized_at  timestamptz,
  PRIMARY KEY (id, observed_at)
) PARTITION BY RANGE (observed_at);
CREATE UNIQUE INDEX chain_txs_event_uq ON chain_txs (chain_id, txid, log_index, observed_at);
  -- dedupe key for watcher idempotency (observed_at here is GD-69); reorg writes a new row w/ status='orphaned' on the old
CREATE INDEX chain_txs_payment_ix ON chain_txs (payment_id) WHERE payment_id IS NOT NULL;
COMMENT ON COLUMN chain_txs.status IS 'Chain-observation status (watcher-owned), deliberately distinct from payments.state (business state).';
SELECT ensure_monthly_partitions('chain_txs');

-- D §2.11
CREATE TABLE chain_cursors (                               -- 02-lld §2.3, one row per chain; invariant: finalized ≤ safe ≤ last_scanned ≤ head
  chain               TEXT PRIMARY KEY REFERENCES chains(id) ON DELETE RESTRICT,   -- ChainKey
  last_scanned_number BIGINT NOT NULL DEFAULT 0,
  last_scanned_hash   TEXT,
  safe_number         BIGINT,                              -- provisional basis for L2s
  finalized_number    BIGINT NOT NULL DEFAULT 0,           -- monotonic; never decreases
  finalized_hash      TEXT,
  vendor_pinned       TEXT,                                -- vendor of the in-flight scan (consistency guard)
  updated_at          timestamptz NOT NULL DEFAULT now()   -- heartbeat; staleness > 60 s pages (05-lld §8.3)
);

CREATE TRIGGER payment_links_set_updated_at BEFORE UPDATE ON payment_links
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER invoices_set_updated_at BEFORE UPDATE ON invoices
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER payout_destinations_set_updated_at BEFORE UPDATE ON payout_destinations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER payments_set_updated_at BEFORE UPDATE ON payments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER chain_cursors_set_updated_at BEFORE UPDATE ON chain_cursors
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

GRANT SELECT, INSERT, UPDATE ON payment_links, invoices, payout_destinations, gas_wallets,
  payments, deposit_addresses, gas_topups, energy_operations, sweeps, chain_txs,
  chain_cursors TO app_rw;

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
DROP TABLE chain_cursors;
DROP TABLE chain_txs;
DROP TABLE sweeps;
DROP TABLE energy_operations;
DROP TABLE gas_topups;
ALTER TABLE payments DROP CONSTRAINT payments_deposit_address_id_fkey;
DROP TABLE deposit_addresses;
DROP TABLE payments;
DROP TABLE gas_wallets;
DROP TABLE payout_destinations;
DROP TABLE invoices;
DROP TABLE payment_links;
