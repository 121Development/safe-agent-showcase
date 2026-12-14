-- Refund proposals: the model can only propose. The visitor confirms the exact order and reason
-- shown, and only then is a review item written (spec: Agent model, request_refund_review).
CREATE TABLE refund_proposals (
  id          TEXT PRIMARY KEY,
  session_id  TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  order_id    TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  reason      TEXT NOT NULL CHECK (length(reason) <= 500),
  created_at  INTEGER NOT NULL,
  confirmed_at INTEGER
);
CREATE INDEX refund_proposals_session ON refund_proposals(session_id);

-- Versioned publishing of public articles (spec: Scoped retrieval, Input screening).
-- An article enters the public index only when status = 'published'. New or changed content
-- starts 'quarantined' and is released after screening (phase 3) or a named person's review.
CREATE TABLE kb_articles (
  id           TEXT NOT NULL,
  lang         TEXT NOT NULL CHECK (lang IN ('en','sv')),
  version      INTEGER NOT NULL,
  title        TEXT NOT NULL,
  author       TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  status       TEXT NOT NULL CHECK (status IN ('quarantined','published','withdrawn')),
  quarantine_reason TEXT,
  reviewed_by  TEXT,
  reviewed_at  INTEGER,
  published_at INTEGER,
  PRIMARY KEY (id, lang)
);
