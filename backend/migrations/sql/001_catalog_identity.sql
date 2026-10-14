-- Up Migration
--
-- P1.T5 wave 1: application role, shared trigger functions, catalog and identity.
-- DDL is transcribed from docs/design/04-lld-data-billing.md (D) §2.2, §2.4, §2.8,
-- §2.12. Every statement is D's text except the differences listed in
-- src/check/manifest.ts DEVIATIONS, asserted by src/check/design-fidelity.spec.ts.
-- Design comments are abridged here; 04-lld stays the reference for them.
-- Never edit an applied migration: add a new one (RULES.md §6.9).

-- The single application role (operator decision 2026-10-14; finer roles = GD-67).
-- NOLOGIN: services log in as their own login roles that are granted app_rw.
DO $role$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'app_rw') THEN
    CREATE ROLE app_rw NOLOGIN;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'app_rw'
             AND (rolcanlogin OR rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
     OR EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members m JOIN pg_catalog.pg_roles r ON r.oid = m.member
                WHERE r.rolname = 'app_rw') THEN
    RAISE EXCEPTION 'role app_rw exists with LOGIN, elevated attributes or role memberships; refusing to grant to it';
  END IF;
END
$role$;
GRANT USAGE ON SCHEMA public TO app_rw;

CREATE EXTENSION IF NOT EXISTS citext;   -- users.email (D §2.8)

-- Shared trigger functions. search_path is pinned on every function this package
-- creates (GD-68): an unpinned function resolves relations through the caller's
-- search_path, where pg_temp comes first and a temp table can shadow a real one.
CREATE FUNCTION set_updated_at() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = public, pg_temp
AS $fn$
BEGIN
  -- Statement time, not transaction start: chain_cursors.updated_at is the
  -- watchers' heartbeat (05-lld §8.3) and a long scan transaction must not age it.
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END
$fn$;

CREATE FUNCTION raise_append_only() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = public, pg_temp
AS $fn$
BEGIN
  RAISE EXCEPTION 'append-only: % on %', TG_OP, TG_TABLE_NAME;
END
$fn$;

-- Monthly range partitions for the current UTC month plus `months_ahead` more
-- (RULES.md §6.8). Idempotent. There is deliberately no DEFAULT partition: a row
-- past the window fails loudly instead of landing somewhere unmanaged. Owner-only.
CREATE FUNCTION ensure_monthly_partitions(
  parent regclass,
  months_ahead integer DEFAULT 3,
  as_of timestamptz DEFAULT now()
) RETURNS integer
  LANGUAGE plpgsql
  SET search_path = public, pg_temp
  SET TimeZone = 'UTC'
  SET DateStyle = 'ISO, YMD'
AS $fn$
DECLARE
  parent_schema text;
  parent_name text;
  first_month date;
  month_start date;
  part_name text;
  part_oid oid;
  created integer := 0;
BEGIN
  IF months_ahead IS NULL OR months_ahead < 0 OR months_ahead > 24 THEN
    RAISE EXCEPTION 'ensure_monthly_partitions: months_ahead must be 0..24, got %', months_ahead;
  END IF;
  SELECT n.nspname, c.relname INTO parent_schema, parent_name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_partitioned_table p ON p.partrelid = c.oid
   WHERE c.oid = parent;
  IF parent_name IS NULL THEN
    RAISE EXCEPTION 'ensure_monthly_partitions: % is not a partitioned table', parent;
  END IF;
  first_month := date_trunc('month', coalesce(as_of, now()))::date;
  FOR i IN 0..months_ahead LOOP
    month_start := (first_month + make_interval(months => i))::date;
    part_name := parent_name || '_p' || to_char(month_start, 'YYYYMM');
    part_oid := to_regclass(format('%I.%I', parent_schema, part_name));
    IF part_oid IS NULL THEN
      EXECUTE format(
        'CREATE TABLE %I.%I PARTITION OF %I.%I FOR VALUES FROM (%L) TO (%L)',
        parent_schema, part_name, parent_schema, parent_name,
        to_char(month_start, 'YYYY-MM-DD') || ' 00:00:00+00',
        to_char((month_start + interval '1 month')::date, 'YYYY-MM-DD') || ' 00:00:00+00');
      created := created + 1;
    ELSIF NOT EXISTS (SELECT 1 FROM pg_inherits WHERE inhrelid = part_oid AND inhparent = parent) THEN
      RAISE EXCEPTION 'ensure_monthly_partitions: %.% exists but is not a partition of %',
        parent_schema, part_name, parent;
    ELSIF (SELECT pg_get_expr(c.relpartbound, c.oid) FROM pg_class c WHERE c.oid = part_oid)
          IS DISTINCT FROM format('FOR VALUES FROM (%L) TO (%L)',
            to_char(month_start, 'YYYY-MM-DD') || ' 00:00:00+00',
            to_char((month_start + interval '1 month')::date, 'YYYY-MM-DD') || ' 00:00:00+00') THEN
      -- Bounds render in UTC and ISO here (SET TimeZone, DateStyle above), as created.
      RAISE EXCEPTION 'ensure_monthly_partitions: %.% does not cover exactly its month',
        parent_schema, part_name;
    END IF;
  END LOOP;
  RETURN created;
END
$fn$;
REVOKE EXECUTE ON FUNCTION ensure_monthly_partitions(regclass, integer, timestamptz) FROM PUBLIC;

-- D §2.2 Catalog
CREATE TABLE chains (
  id            TEXT PRIMARY KEY,                       -- natural key: 'ethereum','bsc','polygon','arbitrum','optimism','base','tron', + testnets
  chain_family  TEXT NOT NULL CHECK (chain_family IN ('evm','tron')),
  numeric_chain_id NUMERIC(20,0),                       -- EVM chainId; TRON uses its own id space. ⚠ verify canonical ids at implementation
  display_name  TEXT NOT NULL,
  is_testnet    BOOLEAN NOT NULL DEFAULT false,
  testnet_of    TEXT REFERENCES chains(id) ON DELETE RESTRICT,  -- charter §2.2 mapping; NULL for mainnets
  explorer_tx_url TEXT NOT NULL,                        -- template, e.g. 'https://etherscan.io/tx/{txid}'
  enabled       BOOLEAN NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE assets (
  id            TEXT PRIMARY KEY CHECK (id ~ '^asset_[a-z0-9_]+$'),  -- readable natural-ish key: 'asset_usdt_tron'
  chain_id      TEXT NOT NULL REFERENCES chains(id) ON DELETE RESTRICT,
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

-- D §2.8 Identity & access
CREATE TABLE merchants (
  id            TEXT PRIMARY KEY CHECK (id ~ '^mer_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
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
  id             TEXT PRIMARY KEY CHECK (id ~ '^usr_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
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

CREATE TABLE sessions (                                    -- merchant/dashboard sessions; contract owned by LLD-E §3.4 (shape frozen here, semantics there)
  id            TEXT PRIMARY KEY CHECK (id ~ '^ses_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),  -- ses_ = D-added prefix (§0; → IV.3)
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  merchant_id   TEXT REFERENCES merchants(id) ON DELETE RESTRICT,  -- active tenant context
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
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE recovery_codes (                              -- pure child rows: no public prefix (IV.3 stance)
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash  TEXT NOT NULL,                                -- argon2id; single-use, burned on use (05-lld §3.2)
  used_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, code_hash)
);

-- D §2.12
CREATE TABLE tos_acceptances (                             -- versioned ToS/Privacy/AUP acceptance records (05-lld §3.1); tos_ = D-added prefix (§0; → IV.3)
  id          TEXT PRIMARY KEY CHECK (id ~ '^tos_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  merchant_id TEXT REFERENCES merchants(id) ON DELETE RESTRICT,
  document    TEXT NOT NULL CHECK (document IN ('tos','privacy','aup')),
  doc_version TEXT NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  ip          INET,
  ua          TEXT,
  UNIQUE (user_id, document, doc_version)                  -- re-acceptance forced on material version bumps = new row per version
);

-- D §2.4 Integration (apps, api_keys)
CREATE TABLE apps (
  id           TEXT PRIMARY KEY CHECK (id ~ '^app_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  merchant_id  TEXT NOT NULL REFERENCES merchants(id) ON DELETE RESTRICT,
  name         TEXT NOT NULL,
  environment  TEXT NOT NULL CHECK (environment IN ('live','test')),   -- test apps route to testnets (charter §2.10)
  origin_url   TEXT,
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (merchant_id, name, environment)
);

CREATE TABLE api_keys (
  id           TEXT PRIMARY KEY CHECK (id ~ '^key_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  app_id       TEXT NOT NULL REFERENCES apps(id) ON DELETE RESTRICT,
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

CREATE TRIGGER merchants_set_updated_at BEFORE UPDATE ON merchants
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Grant classes (src/check/manifest.ts GRANT_CLASSES): R = SELECT; O = SELECT,
-- INSERT, UPDATE; D = O + DELETE; I = SELECT, INSERT. No table grants TRUNCATE.
-- The catalog is read-only to app_rw: assets.decimals is the only place decimals
-- exist, so catalog rows change through reviewed migrations or the owner (P1.T8).
GRANT SELECT ON chains, assets TO app_rw;
GRANT SELECT, INSERT, UPDATE ON merchants, users, apps, api_keys TO app_rw;
GRANT SELECT, INSERT, UPDATE, DELETE ON sessions, totp_credentials, recovery_codes TO app_rw;
GRANT SELECT, INSERT ON tos_acceptances TO app_rw;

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
-- Local and CI only: the runner refuses a down run unless MIGRATIONS_ALLOW_DOWN=1
-- and the database host is loopback (RULES.md §6.9 forward-only in shared envs).
-- The app_rw role is cluster-wide and is never dropped here.
DROP TABLE api_keys;
DROP TABLE apps;
DROP TABLE tos_acceptances;
DROP TABLE recovery_codes;
DROP TABLE totp_credentials;
DROP TABLE sessions;
DROP TABLE users;
DROP TABLE merchants;
DROP TABLE assets;
DROP TABLE chains;
DROP FUNCTION ensure_monthly_partitions(regclass, integer, timestamptz);
DROP FUNCTION raise_append_only();
DROP FUNCTION set_updated_at();
DROP EXTENSION citext;
REVOKE USAGE ON SCHEMA public FROM app_rw;
