# 04 — LLD: Data & Billing (Agent D)

Run date: 2026-10-01. Binding inputs: `00-design-charter.md` (esp. §2.5 service names, §2.7 states, §2.11 IDs/money, §2.12 billing) and `../cryptrum/synthesis-final.md` §3, §7, §12 (billing row), §13.1. This document **owns**: all table names, the ledger chart of accounts + posting rules, the `webhook_outbox` contract, queue names/topology, and counter key schema. Other agents reference these verbatim (charter §5.4).

Design stance in one line: **Postgres 16 is the single source of truth** (including a double-entry fee ledger); Redis is cache + queue transport only, fully re-derivable; money is integer base units end-to-end; billing never touches the payment flow's funds (charter §2.12; contrast Cryptrum's custodial USDT-BEP20 fee wallet, synthesis §13.1).

> **Amendment log (2026-10-05).** Post-review patch wave (FIX-PLAN.md, binding). Applied here: **CR-02** (`webhook_outbox` drops its per-pair webhook-id column and the retired composite prefix — `Webhook-Id` = the event's `evt_` id, §2.5), **CR-03** (`api_keys` secret storage: argon2id hash column replaced by `secret_enc` + `dek_id` envelope encryption, §2.4), **CR-04** (`sweeps.state` CHECK regenerated from 02-lld §6.2 vocabulary + bookkeeping columns, §2.3; §3.6/§4 literals aligned), **CR-09/CR-11 + P-01** (`sweeps.finality` queue row in §5; §3.6 settlement sequence rewritten to the one-transaction settle), **P-03** (job-id scheme in §5), **P-07** (`chain_policy` DDL, §2.11), **P-08** (`staff_users` + `staff_sessions` DDL, §2.12), **P-14** (registry recount to 53 + §7.1 retention rows for all addendum/new tables). Also: full DDL added for the former convention-only tables (§2.8–§2.10) and the ten DESIGN.md II.4.1 addendum tables (§2.11–§2.12, incl. `signing_audit` formalizing 02-lld §9.10 and `idempotency_keys` per 03-lld §3); `payout_destinations` moved from the phase-2/money-out grouping to the MVP money-in wave (§0, §1.3 note 7).
>
> **Amendment log (senior review 2026-10-05).** One literal fix in the `payments` DDL (§2.2): `expiry_reason` CHECK value `'timeout'` → `'window_elapsed'`, aligning to the C-owned public API contract (03-lld §2.1: `window_elapsed | canceled`; interface ownership per charter §5.4). The V-wave transcription had introduced `'timeout'` while citing 03-lld §2.1. Noted in DESIGN.md Appendix B (V-wave bullet).

## 0. Canonical table registry (frozen — use these names verbatim)

| Domain | Tables |
|---|---|
| Identity & access | `merchants`, `users`, `merchant_members`, `sessions`, `totp_credentials`, `recovery_codes`, `audit_log` |
| Integration | `apps`, `api_keys`, `webhook_endpoints`, `webhook_outbox`, `webhook_deliveries`, `events` |
| Catalog | `chains`, `assets`, `payment_methods` |
| Money-in | `payments`, `payment_links`, `invoices`, `invoice_line_items`, `deposit_addresses`, `chain_txs`, `sweeps`, `payout_destinations` (**sweep-critical — moved here from the phase-2/money-out grouping, 2026-10-05**: every sweep FKs an active destination and `signer` policy reads it, so it ships in migration waves 1–2 with the money-in core, not with phase-2 money-out) |
| Money-out (phase-2) | `payouts`, `payout_batches`, `payout_batch_items` |
| Treasury | `gas_wallets`, `gas_topups`, `energy_operations` |
| Billing | `plans`, `subscriptions`, `usage_rollups`, `fee_invoices`, `fee_invoice_items`, `credits`, `ledger_accounts`, `ledger_entries` |
| Compliance | `kyb_records`, `screening_results` (phase-2 hook) |
| Chain infra & policy (II.4.1 addendum + P-07, DDL §2.11) | `chain_cursors`, `chain_recent_blocks`, `chain_nonces`, `signer_keys`, `signing_audit`, `chain_policy` |
| API infra (II.4.1 addendum, DDL §2.11) | `idempotency_keys` |
| Staff & controls (P-08 + II.4.1 addendum, DDL §2.12) | `staff_users`, `staff_sessions`, `dual_control_requests`, `support_grants`, `payout_approvals`, `tos_acceptances` |

**Registry count: 53 tables** — 40 in the original frozen set above (through the Compliance row), + 10 DESIGN.md II.4.1 addendum tables (`chain_cursors`, `chain_recent_blocks`, `chain_nonces`, `signer_keys`, `signing_audit`, `idempotency_keys`, `payout_approvals`, `dual_control_requests`, `support_grants`, `tos_acceptances`), + 3 added by the 2026-10-05 patch wave (`chain_policy` per P-07; `staff_users`, `staff_sessions` per P-08).

ID prefixes: charter §2.11 set (`mer_`, `app_`, `pay_`, `inv_`, `link_`, `addr_`, `tx_`, `po_`, `batch_`, `wh_`, `evt_`, `led_`, `sub_`, `cred_`) **plus** Agent-D-defined additions for tables the charter doesn't prefix: `usr_` (users), `key_` (api_keys), `whd_` (webhook_deliveries), `out_` (webhook_outbox), `acct_` (ledger_accounts), `finv_` (fee_invoices), `swp_` (sweeps), `gw_` (gas_wallets), `gt_` (gas_topups), `en_` (energy_operations), `dest_` (payout_destinations), `kyb_`, `scr_`, `plan_`, `roll_` (usage_rollups), `mm_` (merchant_members). **2026-10-05 additions:** `sta_` (staff_users) and `sts_` (staff_sessions) per P-08 (→ DESIGN.md IV.3 registry), plus D-added `ses_` (sessions), `tos_` (tos_acceptances), `grant_` (support_grants), `dcr_` (dual_control_requests), `poa_` (payout_approvals) — *flagged for IV.3 registration, same path as `aud_`*. `aud_` (E-registered) is shared by `audit_log` and `signing_audit` row ids per IV.3. Natural-/composite-key tables carry no ULID prefix (IV.3 stance): `chain_cursors`, `chain_recent_blocks`, `chain_nonces`, `signer_keys`, `idempotency_keys`, `chain_policy`; pure child rows (`invoice_line_items`, `fee_invoice_items`, `payout_batch_items`, `recovery_codes`) have no public prefix.

## 1. ERD

Cryptrum's inferred model (synthesis §7) is the starting entity list — merchant user, app, payment method catalog, app-payment-method with `collect_address`/`gas_address`, deposit, send, fee ledger with `total_unpaid_fees`, package/subscription with `daily_tnx_limit`. We keep what's sound (per-app integration object, per-chain method catalog with `chain_id` + `token_contract_address`, explicit pipeline states — §13 Adopt) and correct what's broken: real RBAC instead of a single merchant user (synthesis §10 "no roles observed"), a true double-entry ledger instead of a scalar `total_unpaid_fees`, no operational-wallet entity at all (direct sweep, charter §2.1), and no pooled custodial fee balance (§13.1).

### 1.1 ERD-1: Identity, access & integration

```mermaid
erDiagram
    merchants ||--o{ merchant_members : "has"
    users ||--o{ merchant_members : "joins via"
    users ||--o{ sessions : "holds"
    users ||--o| totp_credentials : "enrolls"
    users ||--o{ recovery_codes : "holds"
    merchants ||--o{ audit_log : "scopes"
    users ||--o{ audit_log : "acts in"
    merchants ||--o{ apps : "owns"
    apps ||--o{ api_keys : "authenticates via"
    apps ||--o{ webhook_endpoints : "notifies via"
    apps ||--o{ events : "emits"
    events ||--o{ webhook_outbox : "fans out to"
    webhook_endpoints ||--o{ webhook_outbox : "targets"
    webhook_outbox ||--o{ webhook_deliveries : "attempts"
```

Notes (ERD-1):
1. `merchants` — the business/tenant (KYB subject, plan holder, ledger party). One-line purpose applies to every entity below.
2. `users` — a human login (email + password hash); platform-global, so one person can belong to several merchants.
3. `merchant_members` — membership + role from charter §2.13 verbatim: `owner|admin|finance|developer|viewer`; unique `(merchant_id, user_id)`.
4. `sessions` — server-side sessions **in Postgres, owned by Agent E (LLD-E auth contract)**; table name and FK shape frozen here, semantics there. Never mirrored to Redis (§6).
5. `totp_credentials` / `recovery_codes` — 2FA enrollment (secret encrypted, §7.2) and single-use hashed recovery codes; step-up checks (charter §2.13) read these.
6. `audit_log` — append-only, partitioned (§2.9); every money-moving or security mutation writes a row (charter §2.15 auditability).
7. `apps` — the integration object (Cryptrum's "app", synthesis §7, adopted): environment (`live|test`), name, origin URL; sandbox keys hang off the same merchant (charter §2.10).
8. `api_keys` — `pk_live_…`/`pk_test_…` public id + **envelope-encrypted** secret (`secret_enc` + `dek_id`, CR-03: HMAC request verification needs the raw key, so a hash-only store is cryptographically impossible), scopes, optional IP allowlist (synthesis §13 Adopt: scoped revocable tokens); one-time display is *policy*, not hashing — dashboard re-reveal is step-up-gated and audited (03-lld §1.5, 05-lld §2.2).
9. `events` — immutable business events (`payment.confirmed` …, charter §2.9 catalog); the API's `/v1/events` list and the webhook fan-out source.
10. `webhook_endpoints` — **multiple per app** (vs Cryptrum's single `callback_url`, §13 Adapt), each with its own HMAC secret (encrypted) + enabled event filter.
11. `webhook_outbox` — transactional outbox: one row per (event × endpoint), written in the same DB transaction as the event (contract in §2.6). `webhook-dispatcher` is the only consumer.
12. `webhook_deliveries` — one row per delivery attempt (request/response snapshot, latency, outcome), partitioned monthly; feeds dashboard redelivery UX (charter §2.9).

### 1.2 ERD-2: Catalog, money-in & treasury

```mermaid
erDiagram
    chains ||--o{ assets : "hosts"
    chains ||--o| chains : "testnet_of"
    assets ||--o{ payment_methods : "offered as"
    merchants ||--o{ payment_links : "creates"
    merchants ||--o{ invoices : "issues"
    invoices ||--o{ invoice_line_items : "itemizes"
    apps ||--o{ payments : "creates"
    payment_links ||--o{ payments : "spawns"
    invoices ||--o{ payments : "collected by"
    payments ||--o| deposit_addresses : "assigned"
    deposit_addresses ||--o{ chain_txs : "receives"
    payments ||--o{ chain_txs : "credited by"
    payments ||--o| sweeps : "settled by"
    sweeps ||--o| gas_topups : "preceded by"
    sweeps ||--o| energy_operations : "preceded by (TRON)"
    chains ||--o{ gas_wallets : "funds via"
    gas_wallets ||--o{ gas_topups : "sends"
    gas_wallets ||--o{ energy_operations : "stakes/delegates"
```

Notes (ERD-2):
1. `chains` — chain registry: `chain_family` (`evm|tron`), numeric `chain_id`, finality policy ref (values owned by `confirmator`, LLD-B), explorer URL template, and `testnet_of` self-FK implementing the charter §2.2 mainnet↔testnet mapping (fixes Cryptrum's hand-maintained stale chain marketing, §13 Avoid).
2. `assets` — per-chain token registry: symbol, **`decimals`**, `contract_address` (NULL for native coin), `is_stablecoin`. All amounts everywhere are integer base units + `asset_id`; decimals live **only** here (charter §2.11; closes the 6-vs-18-decimal USDT risk flagged in synthesis §7).
3. `payment_methods` — merchant-facing enablement row (app × asset): enabled flags, min/max amount. Descends from Cryptrum's `app-payment-method` (synthesis §7) **minus** `gas_address` (no operational wallet — direct sweep, charter §2.1) and with `collect_address` renamed/relocated to the merchant-level payout address book (`payout_destinations`, ERD-3) guarded by step-up re-auth (§13 Adopt).
4. `payments` — the core intent + state machine object (states = charter §2.7 verbatim, §2.3 DDL); carries fiat quote (amount, currency, rate, `quote_expires_at`), expected asset amount, received totals, under/over-payment resolution fields.
5. `payment_links` — reusable/one-off hosted-checkout generators (fixed or payer-chosen amount); `invoices` + `invoice_line_items` — B2B documents a payment can settle. Both spawn `payments`; checkout surfaces are LLD-C's.
6. `deposit_addresses` — derived child addresses (HD path, `chain_family`, derivation index; key custody is `signer`'s, LLD-B): status `fresh → assigned → observed → retired → quarantined`, cooldown timestamps implementing charter §2.3 reuse policy. Unique `(chain_family, address)`.
7. `chain_txs` — every observed on-chain transfer touching our addresses (inbound deposits, sweep legs, gas top-ups, payouts): txid, log index, confirmations snapshot, reorg flags. Partitioned monthly (§2.9). Written by `watcher-evm`/`watcher-tron` (event schema owned by LLD-B); FK'd from the business tables.
8. `sweeps` — one row per Option-B direct sweep (deposit address → merchant payout address, charter §2.1): gas cost (native base units), fee-quote USD snapshot for re-billing, `chain_tx_id` of the sweep leg, state.
9. `gas_wallets` — per-chain operator float wallets (charter §2.1); `gas_topups` — native-coin transfers fronted to deposit addresses pre-sweep; `energy_operations` — TRON stake/delegate/burn actions (the explicit `energy_provisioning` state's ledger trail, charter §2.7). Operational logic in LLD-B; the **cost rows land here because billing re-bills them** (§3.3 posting rules).

### 1.3 ERD-3: Billing, money-out (phase-2) & compliance

```mermaid
erDiagram
    plans ||--o{ subscriptions : "priced by"
    merchants ||--o| subscriptions : "subscribes"
    merchants ||--o{ usage_rollups : "metered into"
    merchants ||--o{ fee_invoices : "billed via"
    fee_invoices ||--o{ fee_invoice_items : "itemizes"
    fee_invoice_items }o--o| ledger_entries : "claims"
    merchants ||--o{ credits : "prepays"
    ledger_accounts ||--o{ ledger_entries : "posts to"
    merchants ||--o{ ledger_accounts : "party to"
    fee_invoices ||--o| deposit_addresses : "stablecoin pay-to"
    merchants ||--o{ payout_destinations : "registers"
    merchants ||--o{ payouts : "sends"
    payout_batches ||--o{ payout_batch_items : "contains"
    payout_batch_items ||--o| payouts : "executes as"
    payout_destinations ||--o{ payouts : "receives"
    merchants ||--o| kyb_records : "verified by"
    merchants ||--o{ screening_results : "screened by"
    payout_destinations ||--o{ screening_results : "screened by"
```

Notes (ERD-3):
1. `plans` — catalog: price (fiat minor units), `included_daily_count` N, `value_cap_minor` per-payment ceiling, `overage_bp`, `value_cap_bp`, `hard_limit` flag, `app_limit` (the honest, **published** version of Cryptrum's `daily_tnx_limit`/`fees`/`app_count` schema, synthesis §3.2; metering unit pinned by charter §2.12).
2. `subscriptions` — merchant↔plan with period anchors, `status`, dunning state (§4.7), Stripe subscription ref when fiat-collected.
3. `usage_rollups` — durable per-merchant per-UTC-day settled-payment counts + value sums; written by the hourly rollup job from `payments` (Redis is cache, not truth — §4.4).
4. `fee_invoices` / `fee_invoice_items` — periodic (monthly) or threshold-triggered invoices over accrued receivables; items reference the `ledger_entries` they claim. Collection: Stripe **or** a fresh per-invoice stablecoin `deposit_address` — **never a pooled custodial balance** (charter §2.12; §13.1).
5. `credits` — optional prepaid credit lots (purchase, consumption, expiry), mirrored by `credits:{merchant}` liability accounts; a *ledger* balance, not held customer funds.
6. `ledger_accounts` / `ledger_entries` — the double-entry fee ledger (§3). This replaces Cryptrum's scalar `total_unpaid_fees` + custodial wallet (synthesis §7, §13.1).
7. `payout_destinations` — merchant-registered payout address book (successor of `collect_address`): address, chain_family, label, `verified_at`, **step-up fields** `step_up_user_id`, `step_up_method`, `step_up_at`, `activation_delay_until` (charter §2.13; §13 Adopt of MPIN-style re-auth, hardened). Sweeps may only target an active row (enforced again in `signer` policy, LLD-B). **MVP + sweep-critical (2026-10-05): registered in the money-in group (§0) and ships in migration waves 1–2 with the money-in core — it appears in this phase-2 ERD only because payouts also FK it; full DDL §2.9.**
8. `payouts`, `payout_batches`, `payout_batch_items` — phase-2 money-out (dashed): states = charter §2.7 payout set verbatim; maker-checker fields (`created_by`, `approved_by`, CHECK `approved_by <> created_by`).
9. `kyb_records` — merchant verification lifecycle + IDV vendor refs (synthesis §13 Adapt: vendor, not manual); `screening_results` — phase-2 hook for address/entity screening verdicts (dashed; providers TBD, LLD-E).

## 2. DDL sketches (Postgres 16)

### 2.1 Conventions

**Primary keys: ULID-as-text with typed prefix** (e.g. `pay_01J9GQ3R8ZK5VX2M9T4E6W7Y1C`), per charter §2.11. Justification vs native `uuid`: (a) ULIDs are millisecond-time-ordered → near-append B-tree inserts, markedly less index fragmentation than uuidv4; (b) the typed prefix makes every id self-describing in logs, support tickets, webhook payloads, and `psql` — the Stripe-proven DX win; (c) one id form across API, DB, and queues (no base32↔binary mapping bugs); (d) cost is ~30 bytes vs 16 — acceptable at 10k payments/day (charter §2.15: ~3.65M payments/yr; even ×10 that is small). Native `uuid` (v7) would save space but loses the prefix; if storage ever matters, a `uuid` shadow column is an additive migration. Every PK carries a prefix CHECK, e.g. `CHECK (id ~ '^pay_[0-9A-HJKMNP-TV-Z]{26}$')` (Crockford base32, no I/L/O/U).

Other conventions: `timestamptz` everywhere (UTC); `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at` via trigger; amounts `NUMERIC(78,0)` (covers uint256's 78 digits) + `asset_id` FK; fiat `*_minor BIGINT` + ISO `currency CHAR(3)`; soft deletes only where legally required (`deleted_at`) — money tables are never deleted; FKs `ON DELETE RESTRICT` by default (money history must not cascade away), `ON DELETE CASCADE` only for pure child rows (`invoice_line_items`, `recovery_codes`); state columns are `TEXT` + CHECK against the charter §2.7 vocabulary (readable in psql, cheap to extend by migration; the numeric-enum + human-label pattern of synthesis E1/E2 lives at the API presentation layer per charter §2.7, not in storage).

### 2.2 Catalog

```sql
CREATE TABLE chains (
  id            TEXT PRIMARY KEY,                       -- natural key: 'ethereum','bsc','polygon','arbitrum','optimism','base','tron', + testnets
  chain_family  TEXT NOT NULL CHECK (chain_family IN ('evm','tron')),
  numeric_chain_id NUMERIC(20,0),                       -- EVM chainId; TRON uses its own id space. ⚠ verify canonical ids at implementation
  display_name  TEXT NOT NULL,
  is_testnet    BOOLEAN NOT NULL DEFAULT false,
  testnet_of    TEXT REFERENCES chains(id),             -- charter §2.2 mapping; NULL for mainnets
  explorer_tx_url TEXT NOT NULL,                        -- template, e.g. 'https://etherscan.io/tx/{txid}'
  enabled       BOOLEAN NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE assets (
  id            TEXT PRIMARY KEY CHECK (id ~ '^asset_[a-z0-9_]+$'),  -- readable natural-ish key: 'asset_usdt_tron'
  chain_id      TEXT NOT NULL REFERENCES chains(id),
  symbol        TEXT NOT NULL,                          -- 'ETH','USDT','USDC','BNB','POL','TRX'
  kind          TEXT NOT NULL CHECK (kind IN ('native','erc20','trc20')),
  contract_address TEXT,                                -- NULL iff kind='native'; canonical addresses ⚠ verify at implementation (charter §2.2)
  decimals      SMALLINT NOT NULL CHECK (decimals BETWEEN 0 AND 36),
  is_stablecoin BOOLEAN NOT NULL DEFAULT false,
  enabled       BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT native_has_no_contract CHECK ((kind='native') = (contract_address IS NULL)),
  UNIQUE (chain_id, contract_address),
  UNIQUE (chain_id, symbol, kind)
);
COMMENT ON COLUMN assets.decimals IS
  'THE ONLY place decimals exist. 6-decimal TRON/arbitrum USDT vs 18-decimal BSC USDT etc. — the risk flagged in synthesis §7. Display conversion at edges only.';
```

### 2.3 Money-in core

```sql
CREATE TABLE payments (
  id              TEXT PRIMARY KEY CHECK (id ~ '^pay_[0-9A-HJKMNP-TV-Z]{26}$'),
  merchant_id     TEXT NOT NULL REFERENCES merchants(id),
  app_id          TEXT NOT NULL REFERENCES apps(id),
  payment_link_id TEXT REFERENCES payment_links(id),
  invoice_id      TEXT REFERENCES invoices(id),
  state           TEXT NOT NULL DEFAULT 'created' CHECK (state IN
    ('created','pending','detected','confirming','confirmed',
     'energy_provisioning','sweeping','settled',
     'underpaid','overpaid','expired','failed')),       -- charter §2.7 verbatim; energy_provisioning TRON-only (app-level guard)
  -- quote (pricing service, LLD-C §quotes):
  fiat_amount_minor   BIGINT NOT NULL CHECK (fiat_amount_minor > 0),
  fiat_currency       CHAR(3) NOT NULL,
  asset_id            TEXT NOT NULL REFERENCES assets(id),
  asset_amount_due    NUMERIC(78,0) NOT NULL,            -- base units at quote rate
  quote_rate          NUMERIC(38,18) NOT NULL,           -- display/record only; never used for arithmetic on amounts
  quote_expires_at    timestamptz NOT NULL,
  -- receipts:
  asset_amount_received NUMERIC(78,0) NOT NULL DEFAULT 0,
  underpay_tolerance_bp SMALLINT NOT NULL DEFAULT 0,
  overpay_tolerance_bp  SMALLINT NOT NULL DEFAULT 0,      -- V-wave 2026-10-05: both per-app knobs copied at create (03-lld §2.1; CR-16 defaults)
  deposit_address_id  TEXT REFERENCES deposit_addresses(id),
  -- payer-facing contract columns (V-wave 2026-10-05; the 03-lld §2.1/§5 set — R3 residual b):
  expires_at          timestamptz NOT NULL,               -- payment-window hard boundary (quote_expires_at is only the quote TTL)
  payer_email         TEXT,                               -- optional payer contact (invoice/receipt delivery)
  description         TEXT,                               -- merchant free text shown on checkout
  success_url         TEXT,
  cancel_url          TEXT,                               -- post-payment redirects (03-lld §5.4)
  expiry_reason       TEXT CHECK (expiry_reason IN ('window_elapsed','canceled')),  -- literals per 03-lld §2.1 (C owns the API contract; 'timeout' retired by senior review 2026-10-05)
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
                                                          -- (V-wave 2026-10-05: scanner keys on the hard boundary expires_at, not the quote TTL)
CREATE INDEX payments_rollup_ix ON payments (merchant_id, settled_at) WHERE settled_at IS NOT NULL;  -- hourly rollup scan (§4.4)
COMMENT ON COLUMN payments.usd_value_minor IS
  'USD minor units at settlement quote; frozen input to overage/value-cap posting rules so re-runs are deterministic.';

CREATE TABLE deposit_addresses (
  id             TEXT PRIMARY KEY CHECK (id ~ '^addr_[0-9A-HJKMNP-TV-Z]{26}$'),
  chain_family   TEXT NOT NULL CHECK (chain_family IN ('evm','tron')),
  address        TEXT NOT NULL,
  derivation_path TEXT NOT NULL,                         -- e.g. m/44'/60'/0'/0/123456; key custody in signer (LLD-B)
  derivation_index BIGINT NOT NULL,
  merchant_id    TEXT REFERENCES merchants(id),          -- set on assignment; reuse never crosses merchants (charter §2.3)
  purpose        TEXT NOT NULL DEFAULT 'payment' CHECK (purpose IN ('payment','fee_invoice')),  -- per-invoice stablecoin collection reuses this machinery (§2.12)
  status         TEXT NOT NULL DEFAULT 'fresh' CHECK (status IN ('fresh','assigned','observed','retired','quarantined')),
  assigned_payment_id TEXT REFERENCES payments(id),
  cooldown_until timestamptz,                            -- reuse policy timer (LLD-B owns values)
  -- CR-19 watch-tier columns (V-wave 2026-10-05; DESIGN II.4.2 note 2 — R3 residual a):
  watch_status   TEXT NOT NULL DEFAULT 'active' CHECK (watch_status IN ('active','grace','dormant')),
  watch_from_block BIGINT,                               -- mini-backfill anchor on late activation (LLD-B §2.4)
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX deposit_addresses_addr_uq ON deposit_addresses (chain_family, address);
CREATE UNIQUE INDEX deposit_addresses_deriv_uq ON deposit_addresses (chain_family, derivation_index);
CREATE INDEX deposit_addresses_watchset_ix ON deposit_addresses (chain_family, status)
  WHERE status IN ('assigned','observed');               -- watcher hot set (LLD-B watch-set load)
CREATE INDEX deposit_addresses_watchtier_ix ON deposit_addresses (chain_family, watch_status)
  WHERE watch_status IN ('active','grace');              -- CR-19 tiered watch-set (V-wave 2026-10-05)

CREATE TABLE chain_txs (                                  -- PARTITION BY RANGE (observed_at), monthly (§2.9)
  id            TEXT NOT NULL CHECK (id ~ '^tx_[0-9A-HJKMNP-TV-Z]{26}$'),
  chain_id      TEXT NOT NULL REFERENCES chains(id),
  txid          TEXT NOT NULL,
  log_index     INTEGER NOT NULL DEFAULT -1,             -- -1 = native transfer; else token Transfer log index
  direction     TEXT NOT NULL CHECK (direction IN ('in','out')),
  purpose       TEXT NOT NULL CHECK (purpose IN ('deposit','sweep','gas_topup','payout','energy','fee_invoice_payment','other')),
  asset_id      TEXT NOT NULL REFERENCES assets(id),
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
  -- dedupe key for watcher idempotency; reorg writes a new row w/ status='orphaned' on the old (append-only history, LLD-B reorg contract)
CREATE INDEX chain_txs_payment_ix ON chain_txs (payment_id) WHERE payment_id IS NOT NULL;
COMMENT ON COLUMN chain_txs.status IS 'Chain-observation status (watcher-owned), deliberately distinct from payments.state (business state).';

CREATE TABLE sweeps (
  id             TEXT PRIMARY KEY CHECK (id ~ '^swp_[0-9A-HJKMNP-TV-Z]{26}$'),
  payment_id     TEXT NOT NULL UNIQUE REFERENCES payments(id),
  merchant_id    TEXT NOT NULL REFERENCES merchants(id),
  chain_id       TEXT NOT NULL REFERENCES chains(id),
  from_deposit_address_id TEXT NOT NULL REFERENCES deposit_addresses(id),
  to_payout_destination_id TEXT NOT NULL REFERENCES payout_destinations(id),  -- destination must be a registered, step-up-verified address (charter §2.6 signer policy)
  state          TEXT NOT NULL DEFAULT 'sw_eligible' CHECK (state IN
    ('sw_eligible','sw_deferred','sw_funding_check',
     'sw_energy_delegating','sw_energy_ready',
     'sw_gas_topup_signing','sw_gas_topup_broadcast','sw_gas_topup_confirming','sw_bump_topup',
     'sw_sweep_signing','sw_sweep_broadcast','sw_sweep_confirming','sw_bump_sweep','sw_rebuild',
     'sw_swept','sw_undelegate','sw_failed_operator')),
    -- CR-04: 02-lld §6.2 job-state vocabulary verbatim (B owns semantics, D owns table/naming);
    -- mapping to canonical payment states per 02-lld §6.2 note 1 (sw_swept ⇒ payment `settled` via the P-01 seam, §3.6)
  attempts       SMALLINT NOT NULL DEFAULT 0,              -- CR-04: B's bookkeeping fields (02-lld §6.1); max 5 attempts → sw_failed_operator
  bumps          SMALLINT NOT NULL DEFAULT 0,              -- EVM fee bumps, ≤3 per leg (02-lld §6.5)
  last_error     TEXT,
  sweep_chain_tx_id TEXT,                                  -- soft FK → chain_txs
  gas_topup_id   TEXT REFERENCES gas_topups(id),
  energy_operation_id TEXT REFERENCES energy_operations(id),
  gas_cost_native NUMERIC(78,0),                           -- total fronted cost (topup + sweep leg fees)
  gas_cost_usd_minor BIGINT,                               -- USD quote snapshot at spend (pricing service quote id in metadata) → §3.3 R3
  created_at timestamptz NOT NULL DEFAULT now(),
  swept_at   timestamptz
);
CREATE INDEX sweeps_active_ix ON sweeps (state) WHERE state <> 'sw_swept';
  -- sw_failed_operator stays in the active set deliberately: it is an ops queue, never auto-abandoned (02-lld §6.2 note 3)
```

### 2.4 Integration & events

```sql
CREATE TABLE apps (
  id           TEXT PRIMARY KEY CHECK (id ~ '^app_[0-9A-HJKMNP-TV-Z]{26}$'),
  merchant_id  TEXT NOT NULL REFERENCES merchants(id),
  name         TEXT NOT NULL,
  environment  TEXT NOT NULL CHECK (environment IN ('live','test')),   -- test apps route to testnets (charter §2.10)
  origin_url   TEXT,
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (merchant_id, name, environment)
);

CREATE TABLE api_keys (
  id           TEXT PRIMARY KEY CHECK (id ~ '^key_[0-9A-HJKMNP-TV-Z]{26}$'),
  app_id       TEXT NOT NULL REFERENCES apps(id),
  public_id    TEXT NOT NULL UNIQUE,                     -- 'pk_live_…' / 'pk_test_…' (charter §2.10)
  secret_enc   BYTEA NOT NULL,                           -- CR-03: KMS envelope-encrypted HMAC secret (AES-256-GCM under a DEK, §7.2 pattern) — verification needs the raw key, so hash-only storage is impossible (03-lld §1.5, 05-lld §2.2 design note)
  dek_id       TEXT NOT NULL,                            -- wrapping-key reference (§7.2); one-time display is policy — dashboard re-reveal is step-up-gated + audited
  enc_v        SMALLINT NOT NULL DEFAULT 1,              -- encryption scheme version (§7.2)
  scopes       TEXT[] NOT NULL DEFAULT '{}',             -- C's canonical set verbatim (03-lld §1.6, CR-10): read | write:payments | write:payouts | admin
  ip_allowlist CIDR[],
  last_used_at timestamptz,
  revoked_at   timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX api_keys_live_ix ON api_keys (app_id) WHERE revoked_at IS NULL;

CREATE TABLE events (
  id           TEXT PRIMARY KEY CHECK (id ~ '^evt_[0-9A-HJKMNP-TV-Z]{26}$'),
  app_id       TEXT NOT NULL REFERENCES apps(id),
  merchant_id  TEXT NOT NULL REFERENCES merchants(id),
  type         TEXT NOT NULL CHECK (type IN (
    'payment.created','payment.detected','payment.confirmed','payment.completed',
    'payment.underpaid','payment.overpaid','payment.expired','payment.failed',
    'payout.created','payout.sent','payout.confirmed','payout.failed',
    'batch.completed')),                                  -- charter §2.9 verbatim
  resource_type TEXT NOT NULL, resource_id TEXT NOT NULL,
  payload      JSONB NOT NULL,                            -- exact body delivered (shape owned by LLD-C)
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX events_app_created_ix ON events (app_id, created_at DESC);
```

### 2.5 `webhook_outbox` — frozen contract (consumed by `webhook-dispatcher`, LLD-C delivery logic)

```sql
CREATE TABLE webhook_outbox (
  id            TEXT PRIMARY KEY CHECK (id ~ '^out_[0-9A-HJKMNP-TV-Z]{26}$'),
  event_id      TEXT NOT NULL REFERENCES events(id),
  endpoint_id   TEXT NOT NULL REFERENCES webhook_endpoints(id),
    -- CR-02: no per-pair webhook id column. The `Webhook-Id` header sent on every attempt, retry and
    -- redelivery is the event's `evt_` ULID (`events.id`), stable across retries, redeliveries AND
    -- endpoints (consumer dedupe key, charter §2.9 — Stripe-like semantics, contract owner C, 03-lld §6.3/§6.6).
    -- The pair identity is this row's `out_` PK + the UNIQUE (event_id, endpoint_id) below.
  status        TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending','delivering','delivered','dead')),
  attempt_count SMALLINT NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),     -- schedule column: 1m,5m,30m,2h,6h,24h → dead ≈3d (charter §2.9)
  delivered_at  timestamptz,
  dead_at       timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, endpoint_id)                           -- exactly-once fan-out row per pair
);
CREATE INDEX webhook_outbox_due_ix ON webhook_outbox (next_attempt_at)
  WHERE status IN ('pending','delivering');                -- hot partial index: the relay's only scan
```

**Contract rules (binding on producers and consumer):**
1. **Same-transaction write**: whoever flips a business state (e.g. `billing` settling a payment, `confirmator` confirming) inserts `events` + one `webhook_outbox` row per matching enabled endpoint **in the same Postgres transaction** as the state change. No event is ever emitted outside a committed transaction (classic transactional outbox).
2. **Relay, not source**: `webhook-dispatcher` polls the due partial index (and is additionally nudged via the `webhooks.deliver` queue, §5) — Redis is an accelerator; the outbox row is the truth. Redis loss loses no webhooks.
3. **Claim semantics**: relay claims rows with `UPDATE … SET status='delivering' WHERE id IN (SELECT … FOR UPDATE SKIP LOCKED)`; a `delivering` row older than 10 min is reclaimable (crashed worker).
4. **Attempt log**: every HTTP attempt inserts a `webhook_deliveries` row (endpoint snapshot, request headers incl. `Webhook-Id`/`Webhook-Timestamp`, response code, body prefix ≤4KiB, latency); partitioned monthly, 90d retention (§7.1).
5. **Redelivery**: dashboard redelivery (charter §2.9) resets `status='pending', next_attempt_at=now()` — same row, same `Webhook-Id` (= the event's `evt_` id, CR-02), so consumer dedupe still holds.

### 2.6 Billing core

```sql
CREATE TABLE plans (
  id            TEXT PRIMARY KEY CHECK (id ~ '^plan_[0-9A-HJKMNP-TV-Z]{26}$'),
  code          TEXT NOT NULL UNIQUE,                    -- 'starter','growth','scale','payg'
  price_minor   BIGINT NOT NULL, price_currency CHAR(3) NOT NULL DEFAULT 'USD',
  period        TEXT NOT NULL CHECK (period IN ('month','year')),
  included_daily_count INTEGER NOT NULL,                 -- N settled inbound payments/UTC-day (charter §2.12)
  overage_bp    INTEGER NOT NULL,                        -- fee on usd_value of each settled payment beyond N
  value_cap_minor BIGINT NOT NULL,                       -- per-payment USD ceiling (hybrid cap, charter §2.12)
  value_cap_bp  INTEGER NOT NULL,                        -- bp fee on value above ceiling
  hard_limit    BOOLEAN NOT NULL DEFAULT false,          -- true → soft-block new payments beyond N (§4.5; 402 daily_limit_reached per P-02)
  app_limit     SMALLINT NOT NULL DEFAULT 5,
  rolling_cap_24h_usd_minor BIGINT,                      -- rolling 24 h aggregate settled-value cap (05-lld §1.3 velocity control); NULL = none
  rolling_cap_30d_usd_minor BIGINT,                      -- rolling 30 d aggregate cap; breach → admin risk-queue flag (flag-vs-pause = 05-lld §11.10 / GD)
  active        BOOLEAN NOT NULL DEFAULT true,
  version       INTEGER NOT NULL DEFAULT 1               -- plans are immutable-by-version; price changes mint a new row
);
COMMENT ON TABLE plans IS 'Published metering unit: ONE SETTLED INBOUND PAYMENT (charter §2.12) — the definition Cryptrum never published (synthesis §3.2/§13.1).';

CREATE TABLE subscriptions (
  id            TEXT PRIMARY KEY CHECK (id ~ '^sub_[0-9A-HJKMNP-TV-Z]{26}$'),
  merchant_id   TEXT NOT NULL REFERENCES merchants(id),
  plan_id       TEXT NOT NULL REFERENCES plans(id),
  status        TEXT NOT NULL CHECK (status IN ('trialing','active','past_due','suspended','canceled')),
  current_period_start timestamptz NOT NULL,
  current_period_end   timestamptz NOT NULL,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
  pending_plan_id TEXT REFERENCES plans(id),             -- downgrade queued for period end (§4.8)
  stripe_subscription_id TEXT,                           -- NULL when stablecoin-invoiced
  past_due_since timestamptz,                            -- dunning clock anchors (§4.7): warn d3/d7/d12, suspend at +14d
  suspended_at   timestamptz,
  canceled_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX subscriptions_one_live_uq ON subscriptions (merchant_id)
  WHERE status IN ('trialing','active','past_due','suspended');   -- at most one live subscription

CREATE TABLE usage_rollups (
  id            TEXT PRIMARY KEY CHECK (id ~ '^roll_[0-9A-HJKMNP-TV-Z]{26}$'),
  merchant_id   TEXT NOT NULL REFERENCES merchants(id),
  day           DATE NOT NULL,                            -- UTC day (§4.6 timezone policy)
  settled_count INTEGER NOT NULL DEFAULT 0,
  settled_usd_minor BIGINT NOT NULL DEFAULT 0,
  overage_count INTEGER NOT NULL DEFAULT 0,
  computed_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (merchant_id, day)                               -- idempotent upsert target (§4.4)
);

CREATE TABLE fee_invoices (
  id            TEXT PRIMARY KEY CHECK (id ~ '^finv_[0-9A-HJKMNP-TV-Z]{26}$'),
  merchant_id   TEXT NOT NULL REFERENCES merchants(id),
  period_start  DATE NOT NULL, period_end DATE NOT NULL,
  currency      CHAR(3) NOT NULL DEFAULT 'USD',
  total_minor   BIGINT NOT NULL CHECK (total_minor >= 0),
  status        TEXT NOT NULL DEFAULT 'draft'
                CHECK (status IN ('draft','open','past_due','paid','void','written_off')),
  due_at        timestamptz,
  collection_method TEXT NOT NULL CHECK (collection_method IN ('stripe','stablecoin_address','credits')),
  stripe_invoice_id TEXT,
  pay_to_deposit_address_id TEXT REFERENCES deposit_addresses(id),
    -- UNIQUE per-invoice stablecoin address (purpose='fee_invoice'); NEVER a pooled balance (charter §2.12; §13.1)
  paid_at       timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (merchant_id, period_start, period_end)          -- idempotent monthly generation (§5 billing.invoice)
);
CREATE INDEX fee_invoices_dunning_ix ON fee_invoices (due_at) WHERE status IN ('open','past_due');
```

### 2.7 Ledger tables

```sql
CREATE TABLE ledger_accounts (
  id           TEXT PRIMARY KEY CHECK (id ~ '^acct_[0-9A-HJKMNP-TV-Z]{26}$'),
  code         TEXT NOT NULL UNIQUE,                     -- structured key, §3.2 (e.g. 'ar.fees:mer_01…', 'gas_wallet:ethereum')
  type         TEXT NOT NULL CHECK (type IN ('asset','liability','revenue','expense','contra')),
  merchant_id  TEXT REFERENCES merchants(id),            -- NULL for platform/chain accounts
  chain_id     TEXT REFERENCES chains(id),               -- set for per-chain accounts
  currency_mode TEXT NOT NULL CHECK (currency_mode IN ('fiat_usd','crypto')),  -- an account holds ONE unit kind
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ledger_entries (
  id            TEXT PRIMARY KEY CHECK (id ~ '^led_[0-9A-HJKMNP-TV-Z]{26}$'),
  txn_group_id  TEXT NOT NULL,                           -- ULID; all legs of one business posting share it
  account_id    TEXT NOT NULL REFERENCES ledger_accounts(id),
  direction     TEXT NOT NULL CHECK (direction IN ('debit','credit')),
  -- exactly one of the two amount forms, matching the account's currency_mode:
  amount_minor  BIGINT CHECK (amount_minor > 0),         -- fiat legs (USD minor units)
  amount_base   NUMERIC(78,0) CHECK (amount_base > 0),   -- crypto legs (base units)
  asset_id      TEXT REFERENCES assets(id),              -- required with amount_base
  CONSTRAINT one_amount CHECK ((amount_minor IS NULL) <> (amount_base IS NULL)),
  CONSTRAINT crypto_needs_asset CHECK ((amount_base IS NULL) = (asset_id IS NULL)),
  event_type    TEXT NOT NULL,                           -- posting-rule id, §3.3 (e.g. 'overage_fee_accrued')
  source_type   TEXT NOT NULL, source_id TEXT NOT NULL,  -- e.g. ('payment','pay_…'), ('sweep','swp_…'), ('fee_invoice','finv_…')
  reversal_of   TEXT REFERENCES ledger_entries(id),      -- reversal-not-update (§3.4)
  description   TEXT,
  posted_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ledger_entries_group_ix   ON ledger_entries (txn_group_id);
CREATE INDEX ledger_entries_account_ix ON ledger_entries (account_id, posted_at);
CREATE UNIQUE INDEX ledger_entries_once_uq ON ledger_entries (event_type, source_id, account_id, direction)
  WHERE reversal_of IS NULL;                              -- idempotency: a business event posts to an account once
-- Append-only enforcement:
REVOKE UPDATE, DELETE, TRUNCATE ON ledger_entries FROM app_rw;   -- role-level
CREATE TRIGGER ledger_entries_immutable BEFORE UPDATE OR DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION raise_append_only();             -- belt + suspenders
-- Balance invariant: deferred constraint trigger at COMMIT verifies, per txn_group_id and per unit
-- (currency or asset_id), SUM(debits) = SUM(credits). Sketch in §3.4.
```

*(2026-10-05: the former "remaining tables follow the same conventions" paragraph is replaced by real DDL — §2.8–§2.10 below fill every previously convention-only table, and §2.11–§2.12 add the DESIGN.md II.4.1 addendum tables plus the P-07/P-08 tables. Every column another design doc references now exists.)*

### 2.8 Identity & access (full DDL — formerly convention-only)

```sql
CREATE TABLE merchants (
  id            TEXT PRIMARY KEY CHECK (id ~ '^mer_[0-9A-HJKMNP-TV-Z]{26}$'),
  legal_name    TEXT NOT NULL,
  display_name  TEXT NOT NULL,
  statement_descriptor TEXT,                              -- 05-lld §5.1 Company profile
  country       CHAR(2),                                  -- ISO 3166-1 alpha-2 (KYB jurisdiction)
  website_url   TEXT,                                     -- declared project URL (05-lld §1.3 fronting control)
  declared_industry TEXT,                                 -- AUP enforcement input (05-lld §1.3)
  kyb_status    TEXT NOT NULL DEFAULT 'none' CHECK (kyb_status IN ('none','pending','approved','rejected','needs-info')),
                                                          -- denormalized gate snapshot; truth = kyb_records; live-key issuance re-checks server-side (05-lld §3.1 note 5)
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','closed')),
                                                          -- 'suspended' = compliance/risk suspension (403 account_suspended, P-02 three-way distinction);
                                                          -- billing/dunning suspension lives on subscriptions.status (§4.7; 402 billing_suspended)
  risk_hold     BOOLEAN NOT NULL DEFAULT false,           -- undo-link aftermath (05-lld §3.5): sweeps queue while true; release = dual-control staff action
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz                               -- soft delete only (legal); money history never cascades away (§2.1)
);

CREATE TABLE users (
  id             TEXT PRIMARY KEY CHECK (id ~ '^usr_[0-9A-HJKMNP-TV-Z]{26}$'),
  email          CITEXT NOT NULL UNIQUE,
  email_verified_at timestamptz,                          -- signup gate 1 (05-lld §3.1)
  password_hash  TEXT NOT NULL,                           -- argon2id (m=64 MiB, t=3, p=1 ⚠ tune — 05-lld §2.2); compare-only, hence hashed (CR-03 contrast)
  display_name   TEXT,
  totp_enabled   BOOLEAN NOT NULL DEFAULT false,          -- cheap gate snapshot; enrollment truth = totp_credentials row
  last_login_at  timestamptz,
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','locked','disabled')),  -- 'locked' = throttle/lockout (05-lld §3.2)
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE merchant_members (
  id          TEXT PRIMARY KEY CHECK (id ~ '^mm_[0-9A-HJKMNP-TV-Z]{26}$'),
  merchant_id TEXT NOT NULL REFERENCES merchants(id),
  user_id     TEXT NOT NULL REFERENCES users(id),
  role        TEXT NOT NULL CHECK (role IN ('owner','admin','finance','developer','viewer')),  -- charter §2.13 verbatim
  invited_by  TEXT REFERENCES users(id),
  invited_at  timestamptz,
  accepted_at timestamptz,                                -- NULL = pending invite (05-lld §5.1 Team)
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (merchant_id, user_id)
);
-- "The last owner cannot be removed or downgraded" (05-lld §4.1) — enforced in the shared policy module + a guard trigger.

CREATE TABLE sessions (                                    -- merchant/dashboard sessions; contract owned by LLD-E §3.4 (shape frozen here, semantics there)
  id            TEXT PRIMARY KEY CHECK (id ~ '^ses_[0-9A-HJKMNP-TV-Z]{26}$'),  -- ses_ = D-added prefix (§0; → IV.3)
  user_id       TEXT NOT NULL REFERENCES users(id),
  merchant_id   TEXT REFERENCES merchants(id),             -- active tenant context
  token_hash    BYTEA NOT NULL UNIQUE,                     -- SHA-256 of the opaque 256-bit __Host-gw_session token; rotated in place at login/elevation (row id stays stable for the device list)
  role_snapshot TEXT CHECK (role_snapshot IN ('owner','admin','finance','developer','viewer')),
  csrf_secret   TEXT NOT NULL,
  elevated_until timestamptz,                              -- step-up window (05-lld §3.5)
  ip            INET,
  ua_hash       TEXT,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),         -- 60 min idle timeout enforced in middleware against this
  expires_at    timestamptz NOT NULL,                       -- absolute timeout (12 h)
  revoked_at    timestamptz
);
CREATE INDEX sessions_user_ix ON sessions (user_id) WHERE revoked_at IS NULL;   -- device list + "sign out everywhere"
-- Staff console sessions are NOT here: separate staff_sessions table (§2.12, P-08). Never mirrored to Redis (§6).

CREATE TABLE totp_credentials (
  user_id      TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,   -- one enrollment per user (ERD-1 ||--o|)
  secret_enc   BYTEA NOT NULL,                             -- envelope-encrypted (§7.2) — verification needs plaintext, so encrypted, never hashed
  dek_id       TEXT NOT NULL,
  enc_v        SMALLINT NOT NULL DEFAULT 1,
  confirmed_at timestamptz,                                -- first valid code confirms enrollment (05-lld §3.2)
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE recovery_codes (                              -- pure child rows: no public prefix (IV.3 stance)
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash  TEXT NOT NULL,                                -- argon2id; single-use, burned on use (05-lld §3.2)
  used_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, code_hash)
);

CREATE TABLE audit_log (                                   -- PARTITION BY RANGE (occurred_at), monthly (§2.9); append-only like the ledger (REVOKE + trigger, §2.7)
  id            TEXT NOT NULL CHECK (id ~ '^aud_[0-9A-HJKMNP-TV-Z]{26}$'),
  occurred_at   timestamptz NOT NULL DEFAULT now(),
  actor_type    TEXT NOT NULL CHECK (actor_type IN ('user','api_key','staff','system')),
  actor_id      TEXT,                                      -- usr_/key_ id; staff actors are ALWAYS sta_ ids (P-08); NULL for system
  on_behalf_of  JSONB,                                     -- view-as only: {staff_id: "sta_…", grant_id: "grant_…", ticket_ref} (05-lld §7.1)
  merchant_id   TEXT,                                      -- soft FK (partitioned); NULL for platform-level staff events
  event         TEXT NOT NULL,                             -- LLD-E §7.2 taxonomy names verbatim
  subject_type  TEXT,
  subject_id    TEXT,
  result        TEXT NOT NULL CHECK (result IN ('success','denied','failed')),
  ip INET,
  ua TEXT,
  session_id TEXT, request_id TEXT, trace_id TEXT,         -- correlation (05-lld §8.5)
  before_hash TEXT, after_hash TEXT,                       -- SHA-256 of canonical JSON of the changed fields (05-lld §7.1)
  diff_summary JSONB,                                      -- minimal non-secret display diff (masked values only)
  prev_hash   TEXT,                                        -- per-merchant hash chain (05-lld §7.3; ⚠ optional at MVP)
  PRIMARY KEY (id, occurred_at)
) PARTITION BY RANGE (occurred_at);
CREATE INDEX audit_log_merchant_ix ON audit_log (merchant_id, occurred_at DESC);
CREATE INDEX audit_log_event_ix    ON audit_log (event, occurred_at DESC);
-- Same-transaction rule (05-lld §7.1): a mutation without its audit row cannot commit.
```

### 2.9 Money-in documents, destinations & compliance (full DDL — formerly convention-only)

```sql
CREATE TABLE payment_links (                               -- object shape mirrors 03-lld §2.2 verbatim
  id           TEXT PRIMARY KEY CHECK (id ~ '^link_[0-9A-HJKMNP-TV-Z]{26}$'),
  merchant_id  TEXT NOT NULL REFERENCES merchants(id),
  app_id       TEXT NOT NULL REFERENCES apps(id),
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
  id           TEXT PRIMARY KEY CHECK (id ~ '^inv_[0-9A-HJKMNP-TV-Z]{26}$'),
  merchant_id  TEXT NOT NULL REFERENCES merchants(id),
  app_id       TEXT NOT NULL REFERENCES apps(id),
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
-- The paying `payment` carries invoice_id (§2.3 payments); the API's invoice.payment_id is derived from that FK, not duplicated here.

CREATE TABLE invoice_line_items (                          -- pure child rows: no public prefix (IV.3 stance); ON DELETE CASCADE per §2.1
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invoice_id  TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  position    SMALLINT NOT NULL,
  description TEXT NOT NULL,
  quantity    NUMERIC(12,3) NOT NULL DEFAULT 1,
  unit_amount_minor BIGINT NOT NULL,
  amount_minor BIGINT NOT NULL,
  UNIQUE (invoice_id, position)
);

CREATE TABLE payout_destinations (                         -- MVP + sweep-critical (§0; migration waves 1–2). Crown-jewel lifecycle owned by LLD-E §3.5; signer re-reads the live row at sign time (02-lld §9.5a-3). NO public-API surface (05-lld §4.3).
  id            TEXT PRIMARY KEY CHECK (id ~ '^dest_[0-9A-HJKMNP-TV-Z]{26}$'),
  merchant_id   TEXT NOT NULL REFERENCES merchants(id),
  chain_family  TEXT NOT NULL CHECK (chain_family IN ('evm','tron')),
  chain_id      TEXT REFERENCES chains(id),                -- optional narrowing to one chain; NULL = whole family (binding scope per 05-lld §5.3)
  asset_id      TEXT REFERENCES assets(id),                -- per-asset binding; NULL = all assets of the scope
  address       TEXT NOT NULL,
  label         TEXT,
  status        TEXT NOT NULL DEFAULT 'pending_activation' CHECK (status IN ('pending_activation','active','disabled')),
  activation_delay_until timestamptz,                      -- the 24 h cooling-off window after step-up registration (CR-06; LLD-E §3.5) before sweeps/payouts may target it; signer re-checks (LLD-B). First-binding-before-first-live-payment exception is evaluated server-side + audited.
  verified_at   timestamptz,
  step_up_user_id TEXT REFERENCES users(id),
  step_up_method TEXT,                                     -- 'totp' at MVP (passkeys phase-2)
  step_up_at    timestamptz,
  added_by      TEXT REFERENCES users(id),
  disabled_at   timestamptz,
  replaced_by   TEXT REFERENCES payout_destinations(id),   -- replace = add-new + auto-disable old at activation (05-lld §3.5 note 5)
  first_used_at timestamptz,                               -- first-use notice marker (05-lld §3.5)
  last_swept_at timestamptz,                               -- 05-lld §5.3 row display
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payout_destinations_active_ix ON payout_destinations (merchant_id, chain_family, asset_id) WHERE status = 'active';

CREATE TABLE kyb_records (                                 -- verification lifecycle; PII stays at the IDV vendor (05-lld §1.2 A8)
  id            TEXT PRIMARY KEY CHECK (id ~ '^kyb_[0-9A-HJKMNP-TV-Z]{26}$'),
  merchant_id   TEXT NOT NULL REFERENCES merchants(id),
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','needs-info')),  -- 05-lld §3.1 verbatim
  vendor        TEXT,                                      -- IDV vendor slug (procurement)
  applicant_ref TEXT,                                      -- vendor applicant id (only refs stored, never document images)
  report_ref    TEXT,
  entity_payload_enc BYTEA,                                -- envelope-encrypted KYB form snapshot (§7.2)
  dek_id        TEXT,
  enc_v         SMALLINT NOT NULL DEFAULT 1,
  email_bidx    TEXT,                                      -- HMAC blind index for encrypted-field lookup (OD8)
  declared_industry TEXT,
  project_url   TEXT,
  decided_by    TEXT,                                      -- sta_ id for manual decisions (vendor-"rejected" overrides are dual-control, 05-lld §6.2)
  decided_at    timestamptz,
  submitted_at  timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX kyb_records_live_uq ON kyb_records (merchant_id) WHERE status IN ('pending','needs-info','approved');

CREATE TABLE screening_results (                           -- phase-2 hook (dashed); vendor interface per 05-lld §1.3
  id          TEXT PRIMARY KEY CHECK (id ~ '^scr_[0-9A-HJKMNP-TV-Z]{26}$'),
  merchant_id TEXT REFERENCES merchants(id),
  payout_destination_id TEXT REFERENCES payout_destinations(id),
  subject_type TEXT NOT NULL CHECK (subject_type IN ('entity','address')),
  subject_ref  TEXT NOT NULL,                              -- entity ref or chain address
  vendor       TEXT,
  decision     TEXT NOT NULL CHECK (decision IN ('clear','review','block')),
  lists        TEXT[] NOT NULL DEFAULT '{}',
  vendor_ref   TEXT,
  screened_at  timestamptz NOT NULL DEFAULT now()
);
```

### 2.10 Integration remainder, treasury & money-out (explicit column lists)

```sql
CREATE TABLE webhook_endpoints (
  id          TEXT PRIMARY KEY CHECK (id ~ '^wh_[0-9A-HJKMNP-TV-Z]{26}$'),
  app_id      TEXT NOT NULL REFERENCES apps(id),
  url         TEXT NOT NULL,                               -- HTTPS only; SSRF guard at delivery time (LLD-C §6)
  secret_enc  BYTEA NOT NULL,                              -- envelope-encrypted 'whsec_…' signing secret; reveal = step-up (05-lld §2.2)
  dek_id      TEXT NOT NULL,
  enc_v       SMALLINT NOT NULL DEFAULT 1,
  prev_secret_enc BYTEA,                                   -- dual-secret rotation overlap, 24 h; header carries space-separated v1= values (CR-13)
  prev_secret_expires_at timestamptz,
  enabled_events TEXT[] NOT NULL DEFAULT '{}',             -- filter over the charter §2.9 catalog; '{}' = all
  status      TEXT NOT NULL DEFAULT 'enabled' CHECK (status IN ('enabled','paused','deleted')),  -- pause = merchant/admin webhook ops (RB-07)
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE webhook_deliveries (                          -- PARTITION BY RANGE (attempted_at), monthly; 90 d retention (§7.1)
  id          TEXT NOT NULL CHECK (id ~ '^whd_[0-9A-HJKMNP-TV-Z]{26}$'),
  outbox_id   TEXT NOT NULL,                               -- soft FK → webhook_outbox (partitioned table; app-enforced)
  endpoint_id TEXT NOT NULL,
  attempt     SMALLINT NOT NULL,
  request_headers JSONB NOT NULL,                          -- snapshot incl. Webhook-Id (= evt_ id, CR-02) + Webhook-Timestamp
  response_status SMALLINT,
  response_body_prefix TEXT,                               -- ≤ 4 KiB (§2.5 rule 4)
  latency_ms  INTEGER,
  outcome     TEXT NOT NULL CHECK (outcome IN ('delivered','failed','timeout','ssrf_blocked')),
  attempted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id, attempted_at)
) PARTITION BY RANGE (attempted_at);
CREATE INDEX webhook_deliveries_outbox_ix ON webhook_deliveries (outbox_id, attempt);

CREATE TABLE gas_wallets (                                 -- per-chain operator float wallets (charter §2.1); keys live in signer, never here
  id         TEXT PRIMARY KEY CHECK (id ~ '^gw_[0-9A-HJKMNP-TV-Z]{26}$'),
  chain_id   TEXT NOT NULL REFERENCES chains(id),
  address    TEXT NOT NULL,
  plane      TEXT NOT NULL,                                -- signer operator plane key (02-lld §9.3), e.g. 'evm-operator'
  derivation_index BIGINT,
  status     TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','retiring','retired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (chain_id, address)
);

CREATE TABLE gas_topups (                                  -- native-coin fronting legs pre-sweep (charter §2.1); cost basis for R3
  id          TEXT PRIMARY KEY CHECK (id ~ '^gt_[0-9A-HJKMNP-TV-Z]{26}$'),
  gas_wallet_id TEXT NOT NULL REFERENCES gas_wallets(id),
  sweep_id    TEXT,                                        -- soft FK → sweeps (sweeps also FKs gas_topup_id; sketch-level circularity resolved at implementation)
  deposit_address_id TEXT NOT NULL REFERENCES deposit_addresses(id),
  amount_native NUMERIC(78,0) NOT NULL,
  txid        TEXT,
  chain_tx_id TEXT,                                        -- soft FK → chain_txs
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','broadcast','confirmed','failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz
);

CREATE TABLE energy_operations (                           -- TRON stake/delegate/burn trail behind energy_provisioning (charter §2.7)
  id         TEXT PRIMARY KEY CHECK (id ~ '^en_[0-9A-HJKMNP-TV-Z]{26}$'),
  gas_wallet_id TEXT NOT NULL REFERENCES gas_wallets(id),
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

CREATE TABLE credits (                                     -- prepaid credit lots (charter §2.12 "optional"; OD7 dormant at MVP); balance truth = liab.credits:{mer} ledger account
  id          TEXT PRIMARY KEY CHECK (id ~ '^cred_[0-9A-HJKMNP-TV-Z]{26}$'),
  merchant_id TEXT NOT NULL REFERENCES merchants(id),
  kind        TEXT NOT NULL CHECK (kind IN ('purchase','consumption','expiry','refund')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),   -- sign comes from kind (R6a/R6b postings)
  currency    CHAR(3) NOT NULL DEFAULT 'USD',
  fee_invoice_id TEXT REFERENCES fee_invoices(id),         -- set on consumption (R6b)
  expires_at  timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE fee_invoice_items (                           -- pure child rows: no public prefix (IV.3 stance)
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  fee_invoice_id TEXT NOT NULL REFERENCES fee_invoices(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL CHECK (kind IN ('subscription','overage','value_cap','gas_rebill','adjustment')),
  description    TEXT NOT NULL,
  amount_minor   BIGINT NOT NULL,
  ledger_entry_id TEXT REFERENCES ledger_entries(id),      -- the receivable leg this item claims (§1.3 note 4; R5a/R5b split source)
  UNIQUE (fee_invoice_id, ledger_entry_id)
);

-- Money-out (phase-2, dashed) — DDL ships dormant so the enum surface is stable (03-lld §2.4):
CREATE TABLE payouts (
  id          TEXT PRIMARY KEY CHECK (id ~ '^po_[0-9A-HJKMNP-TV-Z]{26}$'),
  merchant_id TEXT NOT NULL REFERENCES merchants(id),
  payout_destination_id TEXT NOT NULL REFERENCES payout_destinations(id),
  asset_id    TEXT NOT NULL REFERENCES assets(id),
  chain_id    TEXT NOT NULL REFERENCES chains(id),
  amount      NUMERIC(78,0) NOT NULL CHECK (amount > 0),
  state       TEXT NOT NULL DEFAULT 'created' CHECK (state IN
    ('created','approved','queued','signed','broadcast','confirming','confirmed','failed')),  -- charter §2.7 payout set verbatim
  client_reference TEXT,
  description TEXT,
  created_by  TEXT NOT NULL REFERENCES users(id),
  approved_by TEXT REFERENCES users(id),
  approval_ref TEXT,                                       -- poa_ id consumed by signer SignPayout (02-lld §9.5c)
  chain_tx_id TEXT,                                        -- soft FK → chain_txs
  created_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz,
  CONSTRAINT payouts_maker_checker CHECK (approved_by IS NULL OR approved_by <> created_by)
);

CREATE TABLE payout_batches (
  id          TEXT PRIMARY KEY CHECK (id ~ '^batch_[0-9A-HJKMNP-TV-Z]{26}$'),
  merchant_id TEXT NOT NULL REFERENCES merchants(id),
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending_approval','processing','completed')),
                                                           -- API projects processing|completed (03-lld §2.4); draft/pending_approval are dashboard maker-checker stages
  created_by  TEXT NOT NULL REFERENCES users(id),
  approved_by TEXT REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  CONSTRAINT batches_maker_checker CHECK (approved_by IS NULL OR approved_by <> created_by)
);

CREATE TABLE payout_batch_items (                          -- items carry no public prefix (IV.3: they surface as their po_ once executed)
  id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  batch_id  TEXT NOT NULL REFERENCES payout_batches(id) ON DELETE CASCADE,
  position  INTEGER NOT NULL,
  payout_id TEXT REFERENCES payouts(id),
  client_reference TEXT,                                   -- per-item idempotency (03-lld §2.4)
  UNIQUE (batch_id, position),
  UNIQUE (batch_id, client_reference)
);
```

### 2.11 Chain-infra & policy tables (DESIGN.md II.4.1 addendum + P-07; added 2026-10-05)

Logical specs live in 02-lld (§2.3, §4.4, §9.3, §9.9, §9.10) and 03-lld (§3); final DDL is owned here. All five infra tables key on natural/composite columns — no ULID prefix (DESIGN.md IV.3 stance).

```sql
CREATE TABLE chain_cursors (                               -- 02-lld §2.3, one row per chain; invariant: finalized ≤ safe ≤ last_scanned ≤ head
  chain               TEXT PRIMARY KEY REFERENCES chains(id),   -- ChainKey
  last_scanned_number BIGINT NOT NULL DEFAULT 0,
  last_scanned_hash   TEXT,
  safe_number         BIGINT,                              -- provisional basis for L2s
  finalized_number    BIGINT NOT NULL DEFAULT 0,           -- monotonic; never decreases
  finalized_hash      TEXT,
  vendor_pinned       TEXT,                                -- vendor of the in-flight scan (consistency guard)
  updated_at          timestamptz NOT NULL DEFAULT now()   -- heartbeat; staleness > 60 s pages (05-lld §8.3)
);

CREATE TABLE chain_recent_blocks (                         -- reorg-detection ring, last 512 per chain (02-lld §4.4); ring trim = scheduled job
  chain       TEXT NOT NULL REFERENCES chains(id),
  number      BIGINT NOT NULL,
  hash        TEXT NOT NULL,
  parent_hash TEXT NOT NULL,
  seen_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chain, number)
);

CREATE TABLE chain_nonces (                                -- 02-lld §9.9 (allocation owner: signer) + P-05 column
  chain        TEXT NOT NULL,
  address      TEXT NOT NULL,
  next_nonce   BIGINT NOT NULL DEFAULT 0,
  max_observed_pending BIGINT NOT NULL DEFAULT 0,          -- P-05: observations persist by GREATEST() update (can only raise)
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chain, address)
);

CREATE TABLE signer_keys (                                 -- 02-lld §9.3 envelope store; read/written by signer only (role grants)
  environment  TEXT NOT NULL CHECK (environment IN ('live','test')),
  plane        TEXT NOT NULL,                              -- 'evm-deposit','tron-deposit','evm-operator','tron-operator','energy-stake-tron'
  key_version  INTEGER NOT NULL,
  wrapped_dek  BYTEA NOT NULL,                             -- KMS-wrapped data key
  seed_ciphertext BYTEA NOT NULL,                          -- AES-256-GCM under the DEK
  kms_key_arn  TEXT NOT NULL,
  verification_vector TEXT NOT NULL,                       -- first derived address per plane (boot self-test, 02-lld §9.3)
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','frozen','retired')),  -- 'frozen' = compromise-triggered derivation freeze
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (environment, plane, key_version)
);

CREATE TABLE signing_audit (                               -- 02-lld §9.10 FROZEN record shape, formalized as a table (2026-10-05); append-only (REVOKE + trigger, §2.7); separate stream from audit_log — admin.* treasury events reference rows by id (05-lld §7.2)
  audit_id     TEXT PRIMARY KEY CHECK (audit_id ~ '^aud_[0-9A-HJKMNP-TV-Z]{26}$'),  -- aud_ shared with audit_log ids (IV.3)
  ts           timestamptz NOT NULL DEFAULT now(),
  caller_cn    TEXT NOT NULL,                              -- mTLS CN (02-lld §9.4)
  op           TEXT NOT NULL,                              -- allow-listed signer op ('derive-address','sign-sweep','sign-payout','sign-gas-topup', nonce/reaper actions — 02-lld §9.1/§9.9)
  decision     TEXT NOT NULL CHECK (decision IN ('approved','refused')),
  refusal_code TEXT,                                       -- P-06 canonical enum (REFUSED_DESTINATION_NOT_ACTIVE, REFUSED_AMOUNT_EXCEEDS_CONFIRMED, REFUSED_CALLER_NOT_ALLOWED, REFUSED_OP_NOT_ALLOWED, REFUSED_STALE_BINDING, REFUSED_NONCE_CONFLICT, REFUSED_MALFORMED_TX); extendable ⚠ — no CHECK by design
  request_sha256 TEXT NOT NULL,                            -- canonical-JSON digest of the full request
  policy_checks JSONB NOT NULL DEFAULT '[]',               -- [{"guard": "dest-binding", "ok": true}, …]
  key_version  INTEGER,
  plane        TEXT,
  index        BIGINT,                                     -- derivation index (02-lld §9.10 field name kept; valid PG identifier)
  tx_hash      TEXT,
  nonce        BIGINT,
  idempotency_key TEXT,                                    -- 'swp_…:collect:1'-style (CR-05)
  prev_hash    TEXT,
  row_hash     TEXT NOT NULL                               -- hash chain: row_hash = H(prev_hash ‖ canonical row); daily head anchored into audit_log (02-lld §9.10)
);
CREATE INDEX signing_audit_refused_ix ON signing_audit (ts DESC) WHERE decision = 'refused';  -- refusal spike = intrusion signal (05-lld §8.3 SEV1)

-- P-07 (pinned): chain-policy config — DDL owned by D, values referenced by B's §4/§6 (dust floors, min-sweep, fee-ratio caps, high-value tiers)
CREATE TABLE chain_policy (
  chain_id   TEXT NOT NULL REFERENCES chains(id),
  asset_id   TEXT REFERENCES assets(id),                   -- NULL = chain-wide default; an asset row overrides it
  dust_floor_base_units NUMERIC(78,0) NOT NULL,
  min_sweep_usd_minor   BIGINT,
  fee_cap_ratio_bps     INT,
  high_value_tier_usd_minor BIGINT,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX chain_policy_scope_uq ON chain_policy (chain_id, COALESCE(asset_id, '*'));
-- Seed values ⚠ verify at implementation (P-07). Edits are admin actions (audited); workers read-through-cache per §6 rules (policy values are limits, not money decisions).

CREATE TABLE idempotency_keys (                            -- 03-lld §3 semantics verbatim; composite natural key (IV.3)
  api_key_id   TEXT NOT NULL REFERENCES api_keys(id),
  method       TEXT NOT NULL,
  path         TEXT NOT NULL,
  idempotency_key TEXT NOT NULL CHECK (char_length(idempotency_key) <= 255),
  request_fingerprint TEXT NOT NULL,                       -- SHA-256 of the raw body
  state        TEXT NOT NULL DEFAULT 'in_flight' CHECK (state IN ('in_flight','completed')),
  response_status SMALLINT,
  response_body TEXT,                                      -- stored verbatim (byte-identical replay); 429/5xx never stored
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,                       -- created_at + 24 h (charter §2.10); purged at 48 h (§7.1)
  PRIMARY KEY (api_key_id, method, path, idempotency_key)
);
CREATE INDEX idempotency_keys_purge_ix ON idempotency_keys (expires_at);
-- Replay semantics (03-lld §3): completed + same fingerprint ⇒ stored response verbatim (+ Idempotency-Replayed: true);
-- different fingerprint ⇒ 409 idempotency_conflict; in_flight ⇒ 409 idempotency_in_flight (90 s watchdog reap ⚠).
```

### 2.12 Staff identity & control tables (P-08 + DESIGN.md II.4.1 addendum; added 2026-10-05)

Staff identity is E's domain (05-lld §6); DDL lands here per P-08. These tables are deliberately outside the merchant ERDs — the staff zone never shares identity rows with merchant `users`/`sessions`. Dual-control, view-as, and audit `actor` references all point at **`sta_` ids**.

```sql
-- P-08 (pinned): staff identity
CREATE TABLE staff_users (
  id           TEXT PRIMARY KEY CHECK (id ~ '^sta_[0-9A-HJKMNP-TV-Z]{26}$'),
  email        CITEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  idp_subject  TEXT NOT NULL UNIQUE,                       -- SSO subject; no local passwords, ever (05-lld §6.1)
  tier         TEXT NOT NULL CHECK (tier IN ('support','ops','treasury','superadmin')),  -- exactly one tier per person (05-lld §6.1)
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),   -- disabled on IdP deprovision (offboarding)
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE support_grants (                              -- consented view-as grant object (05-lld §6.3); grant_ = D-added prefix (§0; → IV.3)
  id            TEXT PRIMARY KEY CHECK (id ~ '^grant_[0-9A-HJKMNP-TV-Z]{26}$'),
  merchant_id   TEXT NOT NULL REFERENCES merchants(id),
  granted_by    TEXT NOT NULL REFERENCES users(id),        -- merchant owner/admin (05-lld §4.1 row 21)
  scope         TEXT NOT NULL DEFAULT 'read_only' CHECK (scope = 'read_only'),   -- strictly read-only at MVP by construction
  staff_tier_min TEXT NOT NULL DEFAULT 'support' CHECK (staff_tier_min IN ('support','ops','treasury','superadmin')),
  ticket_ref    TEXT,                                      -- set by the ticket-bound approval-link path (05-lld §6.3 consent path b)
  granted_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL,                      -- default 24 h, max 72 h
  revoked_at    timestamptz,
  revoked_by    TEXT REFERENCES users(id)
);
CREATE INDEX support_grants_active_ix ON support_grants (merchant_id) WHERE revoked_at IS NULL;

-- P-08 (pinned): separate staff session table — NOT a partition of merchant sessions; resolves 05-lld §3.4's open point
CREATE TABLE staff_sessions (
  id            TEXT PRIMARY KEY CHECK (id ~ '^sts_[0-9A-HJKMNP-TV-Z]{26}$'),
  staff_user_id TEXT NOT NULL REFERENCES staff_users(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL,                      -- 8 h absolute (05-lld §3.4)
  last_seen_at  timestamptz NOT NULL DEFAULT now(),        -- 15 min idle enforced in middleware
  ip            INET,
  ua            TEXT,
  revoked_at    timestamptz,
  -- columns below complete E's §3.4 session contract on top of the pinned P-08 shape (same mechanism as merchant sessions):
  token_hash    BYTEA UNIQUE,                              -- SHA-256 of the opaque __Host-gw_admin cookie token
  csrf_secret   TEXT,
  elevated_until timestamptz,                              -- step-up window for dual-control confirmations
  view_as_grant_id TEXT REFERENCES support_grants(id)      -- active view-as grant ref (05-lld §3.4 session data)
);
CREATE INDEX staff_sessions_user_ix ON staff_sessions (staff_user_id) WHERE revoked_at IS NULL;

CREATE TABLE dual_control_requests (                       -- staff maker-checker action-request rows (05-lld §6.4); dcr_ = D-added prefix (§0; → IV.3)
  id           TEXT PRIMARY KEY CHECK (id ~ '^dcr_[0-9A-HJKMNP-TV-Z]{26}$'),
  action       TEXT NOT NULL,                              -- 05-lld §6.4 catalog: gas withdrawal/top-up, TRON stake/unstake, plan override, suspension, KYB override, risk-hold release, bulk export, destination-lock removal
  params       JSONB NOT NULL,
  params_hash  TEXT NOT NULL,                              -- SHA-256 canonical JSON; executor validates unchanged before executing
  initiated_by TEXT NOT NULL REFERENCES staff_users(id),   -- sta_ id
  approved_by  TEXT REFERENCES staff_users(id),            -- sta_ id; approver step-up on their own session
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','executed','rejected','expired')),
  expires_at   timestamptz NOT NULL,                       -- created_at + 24 h TTL
  executed_at  timestamptz,
  audit_id     TEXT,                                       -- aud_ row of the execution (both identities audited)
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT dcr_initiator_not_approver CHECK (approved_by IS NULL OR approved_by <> initiated_by)   -- hard rule, all tiers incl. superadmin
);

CREATE TABLE payout_approvals (                            -- approval_ref target for signer SignPayout (02-lld §9.5c; phase-2 active, shape frozen now); poa_ = D-added prefix (§0; → IV.3)
  id          TEXT PRIMARY KEY CHECK (id ~ '^poa_[0-9A-HJKMNP-TV-Z]{26}$'),
  merchant_id TEXT NOT NULL REFERENCES merchants(id),
  payout_id   TEXT REFERENCES payouts(id),
  batch_id    TEXT REFERENCES payout_batches(id),
  asset_id    TEXT NOT NULL REFERENCES assets(id),
  amount      NUMERIC(78,0) NOT NULL,                      -- signer enforces request amount ≤ approval amount (02-lld §9.5c)
  approved_by TEXT NOT NULL REFERENCES users(id),          -- merchant approver (maker-checker, 05-lld §4.1 row 13; approver ≠ initiator enforced on payouts rows)
  step_up_at  timestamptz NOT NULL,                        -- the elevating step-up moment
  expires_at  timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT poa_one_target CHECK ((payout_id IS NULL) <> (batch_id IS NULL))
);

CREATE TABLE tos_acceptances (                             -- versioned ToS/Privacy/AUP acceptance records (05-lld §3.1; inverse of the teardown's checkbox→404); tos_ = D-added prefix (§0; → IV.3)
  id          TEXT PRIMARY KEY CHECK (id ~ '^tos_[0-9A-HJKMNP-TV-Z]{26}$'),
  user_id     TEXT NOT NULL REFERENCES users(id),
  merchant_id TEXT REFERENCES merchants(id),
  document    TEXT NOT NULL CHECK (document IN ('tos','privacy','aup')),
  doc_version TEXT NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  ip          INET,
  ua          TEXT,
  UNIQUE (user_id, document, doc_version)                  -- re-acceptance forced on material version bumps = new row per version
);
```

## 3. Money & ledger design

### 3.1 Money rules (apply everywhere; charter §2.11)

1. **Never float.** No `double`/`float`/JS `number` ever touches an amount; Node code uses `BigInt` (crypto base units) and integer minor units (fiat); DB uses `NUMERIC(78,0)`/`BIGINT`.
2. **Base units only at rest and in transit.** `1 USDT on TRON = 1_000_000` base units; decimals come from `assets.decimals` exactly once, at the presentation edge (`checkout`, `dashboard`, API serializers). Rounding mode for display: banker's rounding, presentation-only.
3. **Rates are records, not calculators.** A stored `quote_rate` explains an amount; the authoritative integer amounts were computed once by `pricing` at quote time. Nothing re-derives money from a rate later.
4. **Cross-unit postings never convert implicitly.** A ledger transaction group may contain legs in different units (see R3 below); balance is enforced **per unit**, and any crypto↔USD linkage is two balanced sub-groups tied by the same `txn_group_id` + a recorded quote id.
5. **Fees are billed, not deducted.** No fee deduction from the payment flow at MVP (charter §2.12) — the sweep moves the payer's full received amount to the merchant; billing runs entirely in this ledger. This is the structural answer to Cryptrum's custody-vs-fees tension (§13.1): their fee rail required a pooled custodial wallet precisely because fees were settled *from held funds*; ours never holds any.

### 3.2 Chart of accounts

Account `code` is a structured key: `<name>[:<merchant_id>|:<chain_id>]`. Per-merchant and per-chain accounts are minted lazily on first posting (upsert by code).

| Code pattern | Type | Unit | Purpose |
|---|---|---|---|
| `ar.fees:{mer}` | asset | USD | Per-merchant fee receivable: subscription charges, overage fees, value-cap fees accrued, not yet collected |
| `ar.gas:{mer}` | asset | USD | Per-merchant gas re-billing receivable (at cost, charter §2.1) |
| `rev.subscription` | revenue | USD | Platform subscription revenue |
| `rev.fees` | revenue | USD | Platform overage + value-cap fee revenue |
| `rev.gas_recovery` | revenue | USD | Gas re-billed at cost (recovery; paired with `exp.gas.*`, net ≈ 0 by design — margin would show here if policy ever changes) |
| `cash.stripe` | asset | USD | Funds received via Stripe (net of Stripe's own fees — gross/fee split ⚠ verify Stripe reporting mapping at implementation) |
| `cash.stablecoin:{chain}` | asset | crypto | Stablecoins received on per-invoice fee addresses, until swept to treasury |
| `gas_wallet:{chain}` | asset | crypto | Mirror of each operator gas wallet's native balance (charter §2.1); reconciled against chain (§3.5) |
| `exp.gas:{chain}` | expense | crypto | Native coin burned fronting top-ups/sweeps/energy |
| `liab.credits:{mer}` | liability | USD | Merchant prepaid credits (optional, charter §2.12) |
| `exp.writeoff` | expense | USD | Uncollectable receivables written off |
| `adj.clearing` | contra | USD/crypto | Manual adjustments (always paired, always referenced to an admin `audit_log` row) |

### 3.3 Posting rules (the only ways money appears in the ledger)

Every rule = one `txn_group_id`, posted idempotently (unique index §2.7) inside the same DB transaction as its trigger. `{mer}` = merchant, `{ch}` = chain. All rules are executed by `billing` except the settlement set R2/R2b/R3a/R3b, which `confirmator` posts via billing's shared posting library inside the P-01 one-transaction settle as the `sweeps.finality` consumer (CR-09/CR-11; single code path, ⚠ finalize module boundary at implementation).

| # | `event_type` | Trigger (producer) | Debit | Credit | Amount source |
|---|---|---|---|---|---|
| R1 | `subscription_charge` | period start / plan change proration (`billing.invoice` job) | `ar.fees:{mer}` | `rev.subscription` | `plans.price_minor` (or prorated slice, §4.8) |
| R2 | `overage_fee_accrued` | payment → `settled` with today's rollup position > plan N (§4) | `ar.fees:{mer}` | `rev.fees` | `payments.usd_value_minor × plans.overage_bp / 10000` |
| R2b | `value_cap_fee_accrued` | payment → `settled` with `usd_value_minor > plans.value_cap_minor` | `ar.fees:{mer}` | `rev.fees` | `(usd_value_minor − value_cap_minor) × value_cap_bp / 10000` |
| R3a | `gas_spent` | sweep leg final — `gas_cost` DTO carried in the `sweeps.finality` payload (P-01; DTO shape = B's former §7.3 schema per CR-09: top-up + sweep `fee_native`, energy cost) | `exp.gas:{ch}` | `gas_wallet:{ch}` | `sweeps.gas_cost_native` (crypto legs) |
| R3b | `gas_rebill_accrued` | same trigger, same `txn_group_id` as R3a | `ar.gas:{mer}` | `rev.gas_recovery` | `sweeps.gas_cost_usd_minor` (USD quote at spend time, `pricing` quote id recorded) |
| R4 | `gas_wallet_funded` | treasury top-up of operator gas wallet (admin action) | `gas_wallet:{ch}` | `adj.clearing` | on-chain amount (funding source side lives in corporate books, outside this ledger's scope) |
| R5a | `fee_invoice_settled_stripe` | Stripe webhook `invoice.paid` (LLD-C inbound) | `cash.stripe` | `ar.fees:{mer}` + `ar.gas:{mer}` | invoice total, split per `fee_invoice_items` claim lines |
| R5b | `fee_invoice_settled_stablecoin` | `payment.settled` on the invoice's `purpose='fee_invoice'` address (reuses the whole §2.3 pipeline) | `cash.stablecoin:{ch}` | `ar.fees:{mer}` + `ar.gas:{mer}` | received base units; USD valuation = invoice total (over/short → `adj.clearing` with tolerance policy, §8-OD4) |
| R6a | `credit_topup` | merchant buys credits (Stripe or stablecoin, as R5) | `cash.*` | `liab.credits:{mer}` | purchase amount |
| R6b | `credit_consumed` | fee invoice settled from credits | `liab.credits:{mer}` | `ar.fees:{mer}` + `ar.gas:{mer}` | min(credit balance, invoice total) |
| R7 | `receivable_written_off` | admin dunning terminal action (step-up + audit) | `exp.writeoff` | `ar.fees:{mer}` / `ar.gas:{mer}` | outstanding balance |
| R8 | `adjustment` | admin manual correction (maker-checker in `admin`, LLD-E) | `adj.clearing` | target account | operator-entered, bounded by role policy |
| R9 | `entry_reversed` | any correction of a posted group | mirror legs, sides swapped | — | original amounts; `reversal_of` set per leg |

**Design note — alternative considered:** accrue overage per-payment as a *liability estimate* and only recognize revenue at invoice issue (GAAP-style deferral). Rejected for MVP: per-payment accrual to `rev.*` keeps posting rules 1:1 with business events and makes "what do I owe right now" a pure account-balance read; revenue-recognition refinement is an accounting-layer mapping, not a schema change.

### 3.4 Invariants

1. **Balanced per group per unit.** For every `txn_group_id` and every unit (USD, or each `asset_id`): Σ debits = Σ credits. Enforced by a `DEFERRABLE INITIALLY DEFERRED` constraint trigger at COMMIT:
```sql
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
```
2. **Append-only.** No UPDATE/DELETE (role REVOKE + trigger, §2.7). Mistakes are corrected by R9 reversals; `reversal_of` makes the audit trail self-describing.
3. **Attributed.** Every entry carries `(event_type, source_type, source_id)`; no "misc" postings — R8 adjustments must reference an `audit_log` row id in `description`.
4. **Idempotent.** The partial unique index (§2.7) makes re-delivered queue jobs and retried transactions post-once; a second attempt hits the index and no-ops.
5. **Derived balances only.** There is no `balance` column anywhere (vs Cryptrum's scalar `total_unpaid_fees`, synthesis §7); balances are `SUM()` over entries, optionally accelerated by a materialized `ledger_balances` view refreshed by `billing.rollup` — never read for enforcement decisions from cache (§6).

### 3.5 Reconciliation queries (run by `billing.rollup` daily; alert on non-zero)

```sql
-- (a) Merchant outstanding = AR balances (the dashboard "fees due" figure):
SELECT a.merchant_id,
       SUM(CASE direction WHEN 'debit' THEN amount_minor ELSE -amount_minor END) AS owed_minor
FROM ledger_entries e JOIN ledger_accounts a ON a.id = e.account_id
WHERE a.code LIKE 'ar.%' GROUP BY a.merchant_id HAVING SUM(...) <> 0;

-- (b) Ledger vs chain: gas_wallet:{chain} balance must equal on-chain balance ± in-flight:
SELECT a.chain_id, SUM(CASE direction WHEN 'debit' THEN amount_base ELSE -amount_base END) AS ledger_native
FROM ledger_entries e JOIN ledger_accounts a ON a.id = e.account_id
WHERE a.code LIKE 'gas_wallet:%' GROUP BY a.chain_id;   -- compare vs watcher-reported balance (LLD-B)

-- (c) Accrual completeness: every settled payment beyond plan N has exactly one R2 entry:
SELECT p.id FROM payments p
LEFT JOIN ledger_entries e ON e.source_type='payment' AND e.source_id=p.id AND e.event_type='overage_fee_accrued'
WHERE p.state='settled' AND p.settled_at::date = $1 AND <rollup position beyond N> AND e.id IS NULL;

-- (d) Rollup vs truth: usage_rollups.settled_count = COUNT(payments settled that day) per merchant (drift → repair, §4.4).
```

### 3.6 Ledger-posting flow — "payment settles with overage + gas re-bill" (rewritten 2026-10-05 to the P-01 seam)

The sweep-leg finality transport is the P-01 `sweeps.finality` queue (§5): `sweeper` already tracks its own collect/gas txs via chain-adapter `getTxStatus` polling (02-lld §6.7 — watchers do NOT watch merchant payout addresses) and, on terminal observation, emits payload v1 (copied verbatim from P-01; `status`: `"final" | "failed"`):

```json
{"v":1,"sweep_id":"swp_…","payment_id":"pay_…","chain_id":"ethereum","collect_txid":"0x…","status":"final","basis":"finalized","block_height":123,"gas_cost":{"native_base_units":"…","usd_minor":"…","quoted_at":"…"},"observed_at":"…"}
```

```mermaid
sequenceDiagram
    participant SW as sweeper
    participant Q as sweeps.finality queue
    participant CF as confirmator
    participant PG as postgres
    participant RD as redis
    Note over SW: polls its own collect/gas txs via getTxStatus (02-lld §6.7)
    SW->>PG: TX1: sweeps.state='sw_swept', gas_cost_native, gas_cost_usd_minor (job-side terminal write)
    SW->>Q: emit payload v1, jobId swp:{sweep_id}:fin
    Q->>CF: consume (at-least-once)
    CF->>PG: TX2 (ONE tx, P-01): payments.state -> 'settled', settled_at=now(), usd_value_minor frozen
    CF->>PG: TX2: events('payment.completed') + webhook_outbox rows (§2.5 rule 1)
    CF->>PG: TX2: posting library: R3a gas_spent + R3b gas_rebill_accrued (gas_cost DTO, one txn_group)
    CF->>PG: TX2: posting library: position>N -> R2 overage_fee_accrued, usd_value>value_cap -> R2b
    CF->>PG: TX2 commit (unique index §2.7 makes re-delivery a no-op)
    CF->>RD: after commit: EVAL meter Lua (§4.3) -> counter in sync for §4.5 enforcement reads
```

Notes: **1** TX1 is `sweeper`'s job-side terminal write (`sw_swept`, CR-04 vocabulary — the payment-side terminal state is written only by `confirmator`, CR-11); the payload's `gas_cost` DTO (the former 02-lld §7.3 schema, CR-09) means the consumer needs no chain read. **2** TX2 is the P-01 one-transaction settle executed by `confirmator`, sole writer of `settled`: terminal state + `events`/`webhook_outbox` (§2.5 rule 1 — `payment.completed`, the charter §2.9 event name for `settled`, fires iff the settlement committed) + **all** settlement postings via `billing`'s shared posting library. R3a+R3b share one `txn_group_id` (crypto legs and USD legs balance independently, invariant 1); the R2/R2b billable position is derived from Postgres truth (`usage_rollups` + live count, §4.4) under the terminal row lock, so a billing-logic failure aborts the whole settle and the §2.7 partial unique index makes re-delivered jobs post-once. **3** The metering Lua (§4.3) runs **after commit** (P-01): it keeps the Redis counter in line for the §4.5 enforcement read path and dashboards — advisory cache; Postgres already decided the fee. If the EVAL fails, §4.4 rebuild repairs the counter. **4** On `status: "failed"`, `confirmator` routes to the sweep-retry/operator path defined in 02-lld §6 (`sw_failed_operator` is an ops queue, never auto-abandoned); the payment stays pre-settled and nothing posts.

## 4. Metering engine LLD

Metering unit (published, charter §2.12): **one settled inbound payment**. Payout legs, refunds, expired/underpaid payments, sandbox payments, and fee-invoice payments to our own `purpose='fee_invoice'` addresses do **not** count. (This published definition is the direct fix for Cryptrum's UNKNOWN "transaction" unit, synthesis §3.2/§13.1.)

### 4.1 Counter key schema (frozen; Redis)

```
meter:{merchant_id}:{yyyymmdd}      -- INTEGER, settled-payment count for that UTC day
meter:{merchant_id}:{yyyymmdd}:usd  -- INTEGER, settled USD minor-unit sum (INCRBY; dashboards + abuse heuristics)
```
`{merchant_id}` is the full `mer_…` ULID; `{yyyymmdd}` is the **UTC** calendar day of `settled_at`. TTL: `EXPIRE 172800` (48h), set only when the key is created — a day key lives through its own day plus ≥24h of grace for late rollups, then self-cleans. Sandbox (`environment='test'`) payments use `meter:test:{merchant_id}:{yyyymmdd}` and never touch billing.

### 4.2 Metering point

The single increment site is `confirmator`'s settlement path — the EVAL runs immediately after the settle transaction commits (P-01; §3.6 note 3). Exactly-once is anchored in Postgres, not Redis: `settled_at` is set under the row lock that performs the terminal transition, so only one process ever observes the transition and runs the increment. If the increment then fails (Redis down), the counter is temporarily low — repaired by rollup rebuild (§4.4); the ledger is unaffected because the settlement transaction derives the billable position from Postgres (§3.6 note 2).

### 4.3 Atomic check-and-increment — Lua script (chosen) 

```lua
-- KEYS[1]=meter:{mer}:{day}  ARGV[1]=ttl(172800) ARGV[2]=usd_minor KEYS[2]=KEYS[1]..':usd'
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
redis.call('INCRBY', KEYS[2], ARGV[2])
if redis.call('TTL', KEYS[2]) < 0 then redis.call('EXPIRE', KEYS[2], ARGV[1]) end
return n   -- the payment's 1-based position in today's count
```

**Why Lua over INCR-then-check + compensation:** (a) one round trip returns the authoritative *position*, which is what posting rule R2 needs (`position > N` decides overage) — with plain INCR+GET, two settlements racing can both read the same post-increment snapshot only if they issue separate commands, and compensation logic ("oops, decrement") reintroduces the lost-update class we're avoiding; (b) the script is 4 commands, O(1), no keys-cross-slot issues (single logical Redis, charter §2.4); (c) failure semantics are clean — the script either ran (position returned) or didn't (exception → fall back to Postgres count). Compensation-style INCR-then-check is acceptable where the result is only advisory, but position feeds a fee posting; precision is cheap here, so buy it. *(P-01 note, 2026-10-05: the billable position itself is now re-derived from Postgres inside the one-transaction settle — §3.6 note 2 — and the Lua, run post-commit, is the enforcement/dashboard fast path; the atomic-position rationale above is unchanged for that path.)*

### 4.4 Durable truth: `usage_rollups`

Hourly `billing.rollup` job (per-merchant fan-out, §5):
```sql
INSERT INTO usage_rollups (id, merchant_id, day, settled_count, settled_usd_minor, overage_count, computed_at)
SELECT gen_roll_id(), p.merchant_id, (p.settled_at AT TIME ZONE 'UTC')::date,
       COUNT(*), COALESCE(SUM(p.usd_value_minor),0),
       GREATEST(COUNT(*) - pl.included_daily_count, 0), now()
FROM payments p JOIN subscriptions s ON s.merchant_id = p.merchant_id AND s.status IN ('active','past_due','suspended')
JOIN plans pl ON pl.id = s.plan_id
WHERE p.state = 'settled' AND p.settled_at >= $window_start AND p.settled_at < $window_end
GROUP BY p.merchant_id, 2, pl.included_daily_count
ON CONFLICT (merchant_id, day) DO UPDATE
SET settled_count = EXCLUDED.settled_count,
    settled_usd_minor = EXCLUDED.settled_usd_minor,
    overage_count = EXCLUDED.overage_count,
    computed_at = now();
```
Idempotent by construction (recomputes the whole day from `payments`, upserts). **Redis is cache, Postgres is truth**: any Redis↔rollup drift found by reconciliation query (d) resolves in favor of Postgres, and counters are rebuilt by `SET meter:{mer}:{day} <true count> KEEPTTL`-style repair (today's partial day rebuilt as rollup-to-hour + live query for the remainder).

### 4.5 Plan enforcement read path (`api`, at payment creation — enforcement ≠ metering)

```mermaid
flowchart TB
    A["api: POST /v1/payments"] --> B{"subscription status?"}
    B -->|"suspended (dunning §4.7)"| X["402 problem+json: billing_suspended - no new payments"]
    B -->|"active / past_due"| C["read plan (Redis cache, 5m TTL §6)"]
    C --> D["GET meter:{mer}:{today}"]
    D -->|"Redis miss/down"| D2["COUNT(payments settled today) from usage_rollups + live tail - never fail open silently"]
    D --> E{"count vs plan N"}
    D2 --> E
    E -->|"count < N"| F["allow - create payment"]
    E -->|"count >= N, hard_limit=false"| G["allow + overage_expected flag in API response - fee will accrue at settlement (R2)"]
    E -->|"count >= N, hard_limit=true"| H["soft-block: 402 daily_limit_reached - existing in-flight payments unaffected"]
    F & G --> I["settlement later: confirmator posts R2/R2b inside the P-01 settle tx (position from §4.4 truth) - post-commit Lua §4.3 keeps this counter fresh"]
```

Notes: **1** Enforcement reads *today's settled count* (cheap, cached); the billable decision is made only at settlement from the Lua position / Postgres recount — so a merchant can't be charged overage for payments that never settle. **2** Soft-block blocks **new payment creation only**; it never touches detection, confirmation, or sweeping of funds already sent (see §4.7 rule 4). **3** `past_due` still creates payments — degradation is graduated (§4.7). **4** Value-cap is *not* checked at creation (amount may be payer-chosen at checkout); it is applied at settlement: `usd_value_minor > plans.value_cap_minor` → posting rule R2b (small bp fee on the excess — hybrid cap, charter §2.12). The API surfaces `value_cap_minor` so merchants can warn payers (LLD-C).

### 4.6 Timezone policy

"Daily" = **UTC calendar day of `settled_at`**, documented in API docs, plan pages, and ToS; dashboard shows "resets 00:00 UTC (hh:mm local)". Rationale: single unambiguous boundary, immune to merchant-timezone edits moving usage between billing days. (⚠ revisit per-merchant billing timezone only if enterprise demand materializes — it forces rollup re-keying.)

### 4.7 Dunning state machine (`subscriptions.status` × `fee_invoices.status`)

```
fee_invoice: open --due_at+3d--> past_due --+14d--> (billing acts on subscription)
subscription: active --invoice past_due--> past_due(warn emails d3,d7,d12; dashboard banner)
              past_due --+14d unpaid--> suspended (soft-block new payments; API 402; webhooks keep flowing)
              suspended --invoice paid--> active   |  suspended --+60d--> canceled + R7 write-off (admin-approved)
```
**Rule 4 (invariant, non-negotiable): suspension never blocks sweeps, confirmations, or payout of already-received funds. Merchant funds are never hostage to fee collection.** This is the exact inversion of Cryptrum's design, where fees are debited from a custodial balance the platform controls and mis-sent top-ups are forfeited (synthesis §13.1, E8/E9) — our worst-case lever is refusing *new* business, never withholding money already owed to the merchant. Enforcement location: `api` payment-creation gate only; `sweeper`/`confirmator` have no billing reads at all (they cannot even see dunning state).

### 4.8 Proration & plan changes

- **Upgrade (higher N / higher cap):** immediate. R1 posts a prorated charge: `(new_price − old_price) × remaining_days / period_days` (integer math, remainder to the final day). Today's limit becomes the new N at once (counter unchanged — position just compares against a bigger N).
- **Downgrade:** queued (`subscriptions.pending_plan_id`), applied at `current_period_end`. No mid-period refunds (published policy).
- **Cancel:** `cancel_at_period_end`; PAYG plan (`hard_limit=false`, N=0, pure bp pricing) is the floor merchants land on, keeping metering rules uniform.
- **Period anchor:** subscription anniversary; invoices generated monthly regardless of plan period (annual plans: R1 once, overage/gas invoiced monthly).

## 5. Queue topology (BullMQ on Redis 7)

Naming: dot-separated, owned here. Per-chain event queues are **separate queues per chain** (`chain.events.{chain_id}`), not one queue with a chain field: a halted or reorging chain must not head-of-line-block the others; concurrency, rate limits, and pause/drain are per-chain operational levers (matches one-watcher-per-chain deployment, charter §2.5); the cost (N queue definitions) is trivial at 7+7 chains. All other queues are single logical queues.

| Queue | Producer → Consumer (charter §2.5 names) | Concurrency / rate | Retry/backoff | Idempotency / dedupe key (BullMQ jobId) | Notes |
|---|---|---|---|---|---|
| `chain.events.{chain_id}` | `watcher-evm`/`watcher-tron` → `confirmator` | 8/chain; no rate limit | 5× exp backoff 5s→5m | P-03, by event kind: token log `{chain}:{txid}:{log_index}` · native `{chain}:{txid}:native:{address}` · TRON per-tx finality `{chain}:{txid}:fin` · reorg `{chain}:reorg:{block_hash}` · cursor `{chain}:cursor:{height}` | Payload = LLD-B chain-event schema; consumer upserts `chain_txs` (unique §2.3) |
| `confirmations` | `confirmator` (self-scheduling, delayed jobs) → `confirmator` | 16 | re-schedule til terminal; backoff = per-chain block cadence | `pay:{payment_id}:confirm` | Policy values owned by `confirmator` config (charter §2.8) |
| `sweeps` | `confirmator` (on `confirmed`) → `sweeper` | 4/chain (nonce discipline, LLD-B) | 8× exp 30s→30m, then DLQ | `swp:{sweep_id}` (P-03; the old payment-keyed sweep job id is retired) | One live sweep per payment (`sweeps.payment_id` UNIQUE backstop); job id = the sweep row minted at enqueue (02-lld §6.2 note 6) |
| `gas.topups` | `sweeper` → `sweeper` | 2/chain | 6× exp 30s→15m | `swp:{sweep_id}:gas` | Charter §2.1 fronting; cost rows feed R3 |
| `tron.energy` | `sweeper` → `sweeper` | 2 | 6× exp 30s→15m | `swp:{sweep_id}:energy` | Drives `energy_provisioning` state (charter §2.7); stake/delegate ops in LLD-B |
| `sweeps.finality` | `sweeper` → `confirmator` (sole writer of `settled`, CR-11) | 8 | 5× exp backoff 5s→5m, then DLQ | `swp:{sweep_id}:fin` (P-01/P-03) | **P-01 seam (CR-11).** Producer keeps its own collect/gas-tx tracking via chain-adapter `getTxStatus` polling (02-lld §6.7); watchers do NOT watch merchant payout addresses. Payload v1 pinned in §3.6 (`status: "final"\|"failed"` + `gas_cost` DTO per CR-09). On `"final"` the consumer runs the §3.6 one-transaction settle then the post-commit metering Lua (§4.3); on `"failed"` it routes to the 02-lld §6 sweep-retry/operator path — payment stays pre-settled |
| `webhooks.deliver` | outbox writers (via relay nudge) → `webhook-dispatcher` | 32; 10 rps **per endpoint** (limiter group) | schedule from `webhook_outbox.next_attempt_at` (1m,5m,30m,2h,6h,24h, charter §2.9) | `out:{outbox_id}:a{attempt}` | Truth = outbox table (§2.5); queue is accelerator |
| `billing.rollup` | repeatable (hourly cron) → `billing` | 4 | 3× exp 1m→15m | `rollup:{yyyymmddhh}` | §4.4 upsert + reconciliation (a)–(d) + ledger-balance matview refresh |
| `billing.invoice` | repeatable (daily 00:10 UTC) → `billing` | 2 | 3× exp 5m→1h | `invoice:{mer}:{period_end}` | Monthly generation (unique §2.6), R1 proration, dunning ticks (§4.7) |
| `notifications.email` | `api`/`billing`/`dashboard` → `webhook-dispatcher` (outbound-delivery service doubles as mailer worker) | 8; provider rate limit | 5× exp 1m→1h | `mail:{template}:{entity_id}` | Dunning, low-gas alerts, invoice receipts. Design note — alternative: a dedicated `notifier` service; rejected to hold the charter §2.5 service list fixed |

Conventions (all queues): exponential backoff **with full jitter**; `removeOnComplete: {age: 24h}`, failures retained 7d; **DLQ convention**: after max attempts the consumer moves the job to `{queue}.dlq` (a real queue, not just BullMQ failed state) with the error chain in job data — `admin` lists DLQs with replay/discard (LLD-E runbook); **poison messages**: a job failing with a *deterministic* error class (validation, unique-violation-on-non-idempotent-path, schema mismatch) short-circuits straight to DLQ on attempt 1 — retries are for transient faults only; every consumer is idempotent against Postgres state (upsert/unique indexes), so at-least-once delivery is safe everywhere.

**Redis loss blast radius + recovery.** Redis holds: BullMQ state, meter counters, caches. All three are re-derivable from Postgres: (1) flush/replace Redis; (2) run the **requeue sweep** (one `billing`-owned script): re-enqueue `webhook_outbox` rows in (`pending`,`delivering`), `payments` in (`confirming`,`confirmed`,`energy_provisioning`,`sweeping`) → `confirmations`/`sweeps`, `sweeps` in non-terminal states → `gas.topups`/`tron.energy`, `sweeps` at `sw_swept` whose payment is not yet `settled` → re-emit `sweeps.finality` (P-01 seam closes gapless), missed repeatable jobs re-registered; (3) rebuild today's `meter:*` keys from `usage_rollups` + live `payments` count (§4.4); (4) caches refill lazily. Watcher cursors live in Postgres (LLD-B), so detection resumes with no gap; worst case is duplicate job delivery, which idempotency keys absorb. Target: recovery script ≤10 min, inside charter §2.15 RTO.

## 6. Caching strategy (Redis)

| Cacheable | Key | TTL | Invalidation |
|---|---|---|---|
| Plan + subscription snapshot per merchant | `cache:plan:{mer}` | 5m | Explicit `DEL` on plan change / dunning transition (same transaction's post-commit hook) + TTL backstop |
| Catalog (`chains`, `assets`, `payment_methods` per app) | `cache:catalog:{app}` | 5m | `DEL` on admin catalog edit; version stamp in payload |
| Fiat quotes | `cache:quote:{asset}:{fiat}` | **= quote validity window** (owned by `pricing`, LLD-C) | TTL only — a quote is immutable; never refreshed in place |
| API-key auth lookup (hash → scopes/app) | `cache:key:{public_id}` | 60s | `DEL` on revoke **plus** pub/sub `key.revoked` broadcast so all `api` pods drop it ≤1s; 60s TTL is the hard ceiling on revocation lag — accepted, documented |
| Metering counters | `meter:*` (§4.1) | 48h | Not a cache of a row — a counter rebuilt from truth (§4.4) |
| Idempotency-key response snapshots | `idem:{app}:{key}` | 24h (charter §2.10) | TTL; paired durable unique index §2.3 guarantees correctness if Redis loses it |

**Never cached (read from Postgres in the deciding transaction, always):** ledger balances and any AR/credit position used to gate an action; `payments`/`payouts`/`sweeps` state read for money decisions (sweep eligibility, payout approval, settlement); `payout_destinations` rows (signer re-verifies from PG, LLD-B); webhook endpoint secrets (dispatcher reads per delivery; they're encrypted at rest and rotate); KYB/suspension gates for money-out; anything feeding posting rules R1–R9. **Sessions: Postgres, not Redis — owned by Agent E (LLD-E); respected here**: the `sessions` table is the only session store; Redis holds no auth state, so Redis loss logs nobody out and elevates nobody.

Rule of thumb (binding): Redis may make a request *faster* or a limit *approximate*; it may never make a money decision *different*. Any new cache proposal is tested against: "if this key is stale or gone, can funds move wrongly?" — if yes, it doesn't get cached.

## 7. Data lifecycle & compliance

### 7.1 Retention schedule (per data class)

| Data class | Tables | Retention | Disposal |
|---|---|---|---|
| Financial records | `payments`, `sweeps`, `ledger_entries`, `ledger_accounts`, `fee_invoices(+items)`, `credits`, `usage_rollups`, `payouts*`, `gas_topups`, `energy_operations` | **≥7 years** after fiscal year close (⚠ verify exact statutory minimum per operating jurisdiction with counsel) | Archive to object storage (parquet, WORM bucket) after 3y hot; never hard-delete inside window |
| Chain observations | `chain_txs` | 24 monthly partitions hot; then archived (public-chain data is re-derivable, but keep for reconciliation evidence) | `DETACH PARTITION` → export → drop |
| Webhook payloads & attempts | `webhook_deliveries` (bodies), `webhook_outbox` terminal rows | **90 days** (bodies may embed merchant order data — minimize) | Partition drop monthly; `events` rows (our own payloads) keep 13 months for API `/v1/events` |
| Audit | `audit_log` | Append-only; 12 monthly partitions hot, then WORM archive, ≥7y | Export + drop partition; hash-chained export manifest (LLD-E) |
| KYB PII | `kyb_records` + document object storage | Business relationship + 5–7y post-termination (AML-style horizon; ⚠ counsel) | Deletion workflow: admin-initiated, maker-checker, writes `audit_log`, crypto-erase via DEK destruction (below) |
| Sessions, TOTP, recovery codes | `sessions`, `totp_credentials`, `recovery_codes` | Sessions purged 30d after expiry; credentials live with the user | Hard delete (not financial) |
| Sandbox data | all `environment='test'` rows | 13 months rolling | Scheduled purge job |
| Signer audit (P-14) | `signing_audit` | **Financial class: ≥7 years** (hash-chained; daily head anchored into `audit_log`, 02-lld §9.10) | WORM archive after 12 months hot; never hard-delete inside window |
| Consent records (P-14) | `tos_acceptances` | **7 years** after relationship end (contract-formation evidence) | Archive to WORM; no hard delete inside window |
| Idempotency store (P-14) | `idempotency_keys` | 24 h validity window (charter §2.10); **purged at 48 h** | Scheduled purge job on `expires_at` index |
| Support access (P-14) | `support_grants` | **2 years** from expiry/revocation | Hard delete after window (grant metadata only; reads audited in `audit_log`) |
| Staff identity & maker-checker (P-14) | `staff_users`, `staff_sessions`, `dual_control_requests` | `staff_users` retained ≥7y after offboarding (rows are audit-actor referents — disable, never delete); `staff_sessions` purged 30 d after expiry; `dual_control_requests` ≥7y (money-adjacent approvals, financial class) | Sessions hard-delete; requests WORM archive with financial class |
| Payout approvals & destinations (P-14) | `payout_approvals`, `payout_destinations` | **≥7 years** (financial class — destination/approval history explains every sweep and payout) | Disable/supersede, never hard-delete inside window |
| Chain infra (P-14) | `chain_policy`, `chain_cursors`, `chain_recent_blocks`, `chain_nonces`, `signer_keys` | Current-state operational tables (`chain_recent_blocks` self-trims to the 512-block ring); `signer_keys` rows retained while any address of that `key_version` can still receive funds, retired rows kept ≥7y | n/a (live rows); `signer_keys` never hard-deleted (ciphertext is the DR artifact, 02-lld §9.3) |

*(P-14 alignment notes: `events` 13 months and DLQ/delivery bodies 90 d are already pinned in the rows above per CR-15; `staff_*`/`chain_policy` are the three 2026-10-05 additions, the rest are II.4.1 addendum tables.)*

### 7.2 PII encryption at rest — **application-layer envelope encryption (chosen)**, not pgcrypto

Sensitive columns (`kyb_records` fields, KYB doc object keys, `totp_credentials.secret`, `webhook_endpoints.secret`, user name/DOB fields) are stored as `BYTEA` ciphertext: AES-256-GCM under a per-merchant (per-user for credentials) **DEK**, DEKs wrapped by AWS KMS (same KMS boundary as `signer`'s seed envelope, charter §2.6, different keys/aliases). Columns carry `enc_v` (scheme version) + `dek_id`. Why not pgcrypto: pgcrypto puts plaintext and keys through SQL text (visible to `pg_stat_statements`, server logs, and anyone with DB superuser), can't do per-tenant KMS-rotated keys cleanly, and makes crypto-erasure impossible; app-layer gives **crypto-erase** (destroy DEK → PII unrecoverable across DB, replicas, *and backups* — which is the only honest way to "delete" from PITR history), per-tenant blast radius, and KMS audit of every unwrap. Cost: no SQL-side search on encrypted fields — accepted; lookups use separate HMAC-indexed blind-index columns where needed (email lookup). Base-table TDE comes free from RDS storage encryption underneath.

### 7.3 Backup / replication → charter §2.15 (RPO ≤5 min, RTO ≤1 h)

- **RDS Postgres 16 multi-AZ** (charter §2.14): synchronous standby → in-AZ-failure RPO ≈ 0, failover minutes.
- **Continuous WAL archiving + PITR** (RDS automated backups, 35-day window): restore-to-timestamp granularity ≈ seconds → disaster RPO well under 5 min as long as WAL shipping lag is alerted at 60s (CloudWatch `OldestReplicationSlotLag` / backup age alarms).
- **Daily snapshot copied cross-region** (encrypted) — region-loss story; RPO for that scenario = 24h, documented as beyond the §2.15 target scope ⚠ confirm acceptance or add cross-region WAL shipping.
- **Logical safety net**: nightly `pg_dump --schema` + per-table COPY of `ledger_entries`/`payments` to WORM storage (ransomware/fat-finger class, and the auditor-friendly export).
- **Restore drills**: quarterly game-day restores PITR → staging, measured against RTO 1h with a written runbook (LLD-E runbooks index); the drill validates partitioned tables + triggers + roles survive restore, and replays the §5 requeue sweep afterwards (Redis is empty by design post-restore).
- Redis: no backups needed (fully re-derivable, §5); ElastiCache multi-AZ for availability only.

### 7.4 Migrations — **node-pg-migrate with raw-SQL migrations (chosen)**

Fits the TS monorepo (charter §2.4), runs in CI, and does not fight hand-written DDL (partitions, constraint triggers, REVOKEs — §2.7 — are beyond ORM DSLs). Rules: forward-only in shared environments (down-migrations exist only for local dev); every migration wrapped in a transaction unless `CONCURRENTLY` requires otherwise; **expand/contract for zero-downtime**: (1) *expand* — add nullable column/new table/new index `CONCURRENTLY`, dual-write from code; (2) *migrate* — backfill in batches (≤5k rows, sleep between) with progress table; (3) *contract* — after all pods read the new shape, a later release drops the old column. State CHECK changes (new enum value) are always expand-first (`ALTER … DROP CONSTRAINT; ADD CONSTRAINT … NOT VALID; VALIDATE`). Partition maintenance (create next month's partitions for `chain_txs`, `webhook_deliveries`, `audit_log`) is **not** a migration — it's a scheduled `billing.rollup`-family job with a 3-months-ahead buffer and an alarm on missing-future-partition.

## 8. Open decisions (→ Agent F register)

| # | Decision | Options | D's lean |
|---|---|---|---|
| OD1 | Gas re-bill USD quote source & timing | quote at spend (pinned here, R3b) vs quote at invoice time | At spend — deterministic, dispute-proof; needs `pricing` quote-id persistence (LLD-C) |
| OD2 | `notifications.email` consumer home | `webhook-dispatcher` doubles as mailer (§5) vs new `notifier` service | Keep in `webhook-dispatcher` (charter service list fixed); revisit at phase-2 |
| OD3 | Posting-library ownership for R3a/R3b | `sweeper` posts via shared lib vs emits event consumed by `billing` | Shared lib in-transaction (atomic with sweep terminal write); Agent F confirm with B |
| OD4 | Stablecoin fee-invoice over/underpayment tolerance | fixed ±$1 to `adj.clearing` vs bp-based vs carry to next invoice | Carry delta to next invoice above $1; keeps R5b clean |
| OD5 | Cross-region DR posture | accept 24h snapshot RPO for region loss vs cross-region read replica | Replica once revenue justifies (~+30% DB cost) |
| OD6 | `usage_rollups` granularity | daily only vs + hourly table for live dashboards | Daily + Redis `:usd` key covers dashboards; add hourly only on demand |
| OD7 | Credits sellable at MVP? | ship `credits` tables dormant vs active | Dormant (schema ready, no purchase UI) — charter §2.12 says "optional" |
| OD8 | Blind-index strategy for encrypted PII lookups | per-field HMAC columns vs dedicated search service | HMAC columns, `kyb_records.email_bidx` first |
| OD9 | Statutory retention exact numbers per jurisdiction | 7y assumption | ⚠ verify with counsel at implementation (7.1) |
| OD10 | Plan price currency scope | USD-only billing at MVP | USD-only; multi-currency plans need `plans` row per currency, no schema change |

— End of 04-lld-data-billing.md (Agent D). Frozen contracts herein: §0 table registry, §2.5 `webhook_outbox`, §3.2 chart of accounts, §3.3 posting rules R1–R9, §4.1 counter keys, §5 queue names.




