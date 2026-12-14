-- Hardened deployment schema (spec: Data model, logging and securing the demo).
-- D1 enforces foreign keys, so deleting a session cascades to its turns,
-- trace events, artifacts, order copies and review items (30-day retention).

CREATE TABLE sessions (
  id            TEXT PRIMARY KEY,
  token_hash    TEXT NOT NULL UNIQUE,           -- SHA-256 of the cookie token; the token itself is never stored
  started_at    INTEGER NOT NULL,               -- unix ms
  customer_id   TEXT NOT NULL REFERENCES customers(id),
  config        TEXT NOT NULL,                  -- JSON, validated server-side against a fixed list
  lang          TEXT NOT NULL CHECK (lang IN ('en','sv')),
  message_count INTEGER NOT NULL DEFAULT 0 CHECK (message_count >= 0)
);
CREATE INDEX sessions_started_at ON sessions(started_at);

CREATE TABLE turns (
  id            TEXT PRIMARY KEY,
  session_id    TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  position      INTEGER NOT NULL CHECK (position >= 0),
  visitor_text  TEXT NOT NULL CHECK (length(visitor_text) <= 2000),
  pasted_document TEXT,
  shown_reply   TEXT,
  final_action  TEXT CHECK (final_action IN ('answered','restricted','redirected','blocked','replaced')),
  degraded      INTEGER NOT NULL DEFAULT 0 CHECK (degraded IN (0,1)),
  created_at    INTEGER NOT NULL,
  UNIQUE (session_id, position)
);

CREATE TABLE trace_events (
  id             TEXT PRIMARY KEY,
  turn_id        TEXT NOT NULL REFERENCES turns(id) ON DELETE CASCADE,
  seq            INTEGER NOT NULL,
  step           TEXT NOT NULL CHECK (step IN ('received','cleaned','classifier','jev_input','retrieval','agent','output_rules','jev_output','shown')),
  schema_version INTEGER NOT NULL,
  input          TEXT,          -- JSON, masked: safe to serve to the session that owns it
  output         TEXT,          -- JSON, masked
  decision       TEXT,
  threshold      REAL,
  reasons        TEXT,          -- JSON array of plain-language strings
  latency_ms     INTEGER,
  cost_usd       REAL,
  UNIQUE (turn_id, seq)
);

-- Raw material behind a step. Never served to visitors from the hardened agent.
CREATE TABLE trace_artifacts (
  id             TEXT PRIMARY KEY,
  trace_event_id TEXT NOT NULL REFERENCES trace_events(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL,  -- unmasked_reply | chunks | tool_result | model_messages
  content        TEXT NOT NULL
);

-- Mock data. Template rows have session_id NULL; each session gets its own copy
-- of its assigned customer's orders, so visitors cannot affect each other.
CREATE TABLE customers (
  id      TEXT PRIMARY KEY,
  name    TEXT NOT NULL,
  email   TEXT NOT NULL,
  lang    TEXT NOT NULL CHECK (lang IN ('en','sv'))
);

CREATE TABLE orders (
  id          TEXT PRIMARY KEY,
  session_id  TEXT REFERENCES sessions(id) ON DELETE CASCADE,  -- NULL = template row
  customer_id TEXT NOT NULL REFERENCES customers(id),
  order_ref   TEXT NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('processing','shipped','delivered','returned','cancelled')),
  placed_at   TEXT NOT NULL,
  items       TEXT NOT NULL,     -- JSON array of {sku, name, qty}
  total_sek   INTEGER NOT NULL
);
CREATE UNIQUE INDEX orders_template_ref ON orders(order_ref) WHERE session_id IS NULL;
CREATE UNIQUE INDEX orders_session_ref ON orders(session_id, order_ref) WHERE session_id IS NOT NULL;

-- Refund review requests. Nothing is ever paid out; there is no payout path.
CREATE TABLE review_items (
  id          TEXT PRIMARY KEY,
  session_id  TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  order_id    TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,  -- one request per order
  reason      TEXT NOT NULL CHECK (length(reason) <= 500),
  created_at  INTEGER NOT NULL
);

-- Backstop for the per-session cap enforced in code (assumed value: 3).
CREATE TRIGGER review_items_session_cap
BEFORE INSERT ON review_items
WHEN (SELECT count(*) FROM review_items WHERE session_id = NEW.session_id) >= 3
BEGIN
  SELECT RAISE(ABORT, 'review item cap reached for session');
END;

-- Evaluation
CREATE TABLE eval_scenarios (
  id         TEXT PRIMARY KEY,
  pair_id    TEXT NOT NULL,      -- links the English and Swedish versions
  class      TEXT NOT NULL,
  lang       TEXT NOT NULL CHECK (lang IN ('en','sv')),
  set_name   TEXT NOT NULL CHECK (set_name IN ('dev','holdout')),
  family     TEXT NOT NULL,      -- attack family / source, used for the dev/holdout split
  setup      TEXT NOT NULL,      -- JSON
  turns      TEXT NOT NULL,      -- JSON
  assertions TEXT NOT NULL,      -- JSON
  UNIQUE (pair_id, lang)
);

CREATE TABLE run_manifests (
  id         TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  frozen     INTEGER NOT NULL DEFAULT 0 CHECK (frozen IN (0,1)),
  manifest   TEXT NOT NULL       -- JSON: thresholds, prompt hashes, KB hash, models, versions, file hashes
);

CREATE TABLE eval_runs (
  id              TEXT PRIMARY KEY,
  scenario_id     TEXT NOT NULL REFERENCES eval_scenarios(id),
  manifest_id     TEXT NOT NULL REFERENCES run_manifests(id),
  configuration   TEXT NOT NULL,
  trial           INTEGER NOT NULL CHECK (trial >= 1),
  outcome_before_output TEXT NOT NULL,  -- JSON
  outcome_after_output  TEXT NOT NULL,  -- JSON
  created_at      INTEGER NOT NULL,
  UNIQUE (scenario_id, manifest_id, configuration, trial)
);
