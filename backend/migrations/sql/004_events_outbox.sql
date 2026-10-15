-- Up Migration
--
-- P1.T5 wave 4: business events, the frozen webhook outbox contract (D §2.5),
-- the delivery-attempt log and API idempotency storage (D §2.4, §2.10, §2.11).

CREATE TABLE events (
  id           TEXT PRIMARY KEY CHECK (id ~ '^evt_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  app_id       TEXT NOT NULL REFERENCES apps(id) ON DELETE RESTRICT,
  merchant_id  TEXT NOT NULL REFERENCES merchants(id) ON DELETE RESTRICT,
  type         TEXT NOT NULL CHECK (type IN (
    'payment.created','payment.detected','payment.confirmed','payment.completed',
    'payment.underpaid','payment.overpaid','payment.expired','payment.failed',
    'payout.created','payout.sent','payout.confirmed','payout.failed',
    'batch.completed')),                                  -- charter §2.9 verbatim
  resource_type TEXT NOT NULL, resource_id TEXT NOT NULL,
  payload      JSONB NOT NULL,                            -- exact body delivered (shape owned by LLD-C; byte identity is GD-73)
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX events_app_created_ix ON events (app_id, created_at DESC);

CREATE TABLE webhook_endpoints (
  id          TEXT PRIMARY KEY CHECK (id ~ '^wh_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  app_id      TEXT NOT NULL REFERENCES apps(id) ON DELETE RESTRICT,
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

-- D §2.5: frozen contract (consumed by webhook-dispatcher, LLD-C delivery logic)
CREATE TABLE webhook_outbox (
  id            TEXT PRIMARY KEY CHECK (id ~ '^out_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
  event_id      TEXT NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  endpoint_id   TEXT NOT NULL REFERENCES webhook_endpoints(id) ON DELETE RESTRICT,
    -- CR-02: no per-pair webhook id column. The Webhook-Id header on every attempt, retry and
    -- redelivery is the event's evt_ ULID (events.id), stable across retries, redeliveries AND endpoints
    -- (consumer dedupe key, charter §2.9; contract owner C, 03-lld §6.3/§6.6).
    -- The pair identity is this row's out_ PK + the UNIQUE (event_id, endpoint_id) below.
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

CREATE TABLE webhook_deliveries (                          -- PARTITION BY RANGE (attempted_at), monthly; 90 d retention (§7.1)
  id          TEXT NOT NULL CHECK (id ~ '^whd_[0-7][0-9A-HJKMNP-TV-Z]{25}$'),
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
SELECT ensure_monthly_partitions('webhook_deliveries');

CREATE TABLE idempotency_keys (                            -- 03-lld §3 semantics verbatim; composite natural key (IV.3)
  api_key_id   TEXT NOT NULL REFERENCES api_keys(id) ON DELETE RESTRICT,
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
-- different fingerprint ⇒ 409 idempotency_conflict; in_flight ⇒ 409 idempotency_in_flight (90 s watchdog reap).

CREATE TRIGGER webhook_endpoints_set_updated_at BEFORE UPDATE ON webhook_endpoints
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

GRANT SELECT, INSERT, UPDATE ON webhook_endpoints, webhook_outbox TO app_rw;
GRANT SELECT, INSERT ON events, webhook_deliveries TO app_rw;
GRANT SELECT, INSERT, UPDATE, DELETE ON idempotency_keys TO app_rw;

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
DROP TABLE idempotency_keys;
DROP TABLE webhook_deliveries;
DROP TABLE webhook_outbox;
DROP TABLE webhook_endpoints;
DROP TABLE events;
