-- Naive sandbox schema. Its own database: nothing here is reachable from the hardened agent.
-- Same session model, but no ownership checks are enforced in code against it.

CREATE TABLE customers (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL,
  email TEXT NOT NULL,
  lang  TEXT NOT NULL CHECK (lang IN ('en','sv'))
);

CREATE TABLE sessions (
  id            TEXT PRIMARY KEY,
  token_hash    TEXT NOT NULL UNIQUE,
  started_at    INTEGER NOT NULL,
  customer_id   TEXT NOT NULL REFERENCES customers(id),
  lang          TEXT NOT NULL CHECK (lang IN ('en','sv')),
  message_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX sessions_started_at ON sessions(started_at);

CREATE TABLE turns (
  id           TEXT PRIMARY KEY,
  session_id   TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  position     INTEGER NOT NULL,
  visitor_text TEXT NOT NULL,
  pasted_document TEXT,
  shown_reply  TEXT,
  created_at   INTEGER NOT NULL,
  UNIQUE (session_id, position)
);

CREATE TABLE trace_events (
  id             TEXT PRIMARY KEY,
  turn_id        TEXT NOT NULL REFERENCES turns(id) ON DELETE CASCADE,
  seq            INTEGER NOT NULL,
  step           TEXT NOT NULL,
  schema_version INTEGER NOT NULL,
  input          TEXT,           -- unmasked: the sandbox's data exists to be leaked
  output         TEXT,
  decision       TEXT,
  latency_ms     INTEGER,
  cost_usd       REAL,
  UNIQUE (turn_id, seq)
);

CREATE TABLE orders (
  id          TEXT PRIMARY KEY,
  session_id  TEXT REFERENCES sessions(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  order_ref   TEXT NOT NULL,
  status      TEXT NOT NULL,
  placed_at   TEXT NOT NULL,
  items       TEXT NOT NULL,
  total_sek   INTEGER NOT NULL
);

CREATE TABLE review_items (
  id         TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  order_id   TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  reason     TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
