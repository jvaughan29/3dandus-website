CREATE TABLE publish_state (
  id             INTEGER PRIMARY KEY CHECK (id = 1),
  changed_at     TEXT NOT NULL,
  published_at   TEXT,
  published_keys TEXT NOT NULL DEFAULT '[]',
  requested_at   TEXT
);

INSERT INTO publish_state (id, changed_at) VALUES (1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
