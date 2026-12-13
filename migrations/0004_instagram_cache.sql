-- Single-row cache for the Instagram feed (see worker/instagram.ts).
CREATE TABLE instagram_cache (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  payload TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  -- Set while a background refresh is in flight, so only one runs at a time.
  refreshing_at TEXT
);
