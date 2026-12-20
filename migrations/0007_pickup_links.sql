CREATE TABLE pickup_links (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  token      TEXT NOT NULL UNIQUE,
  label      TEXT NOT NULL,
  address    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  used_at    TEXT
);

ALTER TABLE orders ADD COLUMN pickup_link_id INTEGER REFERENCES pickup_links (id);
ALTER TABLE orders ADD COLUMN pickup_address TEXT;
