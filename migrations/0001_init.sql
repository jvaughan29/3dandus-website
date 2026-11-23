CREATE TABLE orders (
  id                TEXT PRIMARY KEY,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  status            TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'expired')),
  stripe_session_id TEXT UNIQUE,
  stripe_payment_intent TEXT,
  paid_at           TEXT,
  email             TEXT,
  customer_name     TEXT,
  phone             TEXT,
  shipping_address  TEXT, -- JSON from Stripe
  subtotal_cents    INTEGER NOT NULL,
  shipping_cents    INTEGER NOT NULL,
  total_cents       INTEGER NOT NULL,
  currency          TEXT NOT NULL DEFAULT 'aud',
  shipped           INTEGER NOT NULL DEFAULT 0,
  shipped_at        TEXT,
  tracking_number   TEXT,
  notes             TEXT
);

CREATE INDEX idx_orders_status_created ON orders (status, created_at);

CREATE TABLE order_items (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id         TEXT NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  product_slug     TEXT NOT NULL,
  product_name     TEXT NOT NULL,
  colour           TEXT NOT NULL,
  quantity         INTEGER NOT NULL,
  unit_price_cents INTEGER NOT NULL
);

CREATE INDEX idx_order_items_order ON order_items (order_id);
