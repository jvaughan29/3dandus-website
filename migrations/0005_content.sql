CREATE TABLE colours (
  id         TEXT PRIMARY KEY, -- slug of the name at creation; carts reference it, so it never changes
  name       TEXT NOT NULL UNIQUE,
  hex        TEXT NOT NULL CHECK (length(hex) = 7 AND hex GLOB '#*' AND substr(hex, 2) NOT GLOB '*[^0-9a-fA-F]*'),
  -- second colour of a two-tone option
  hex2       TEXT CHECK (hex2 IS NULL OR (length(hex2) = 7 AND hex2 GLOB '#*' AND substr(hex2, 2) NOT GLOB '*[^0-9a-fA-F]*')),
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by TEXT
);

CREATE TABLE products (
  slug             TEXT PRIMARY KEY CHECK (slug <> '' AND slug NOT GLOB '*[^a-z0-9-]*'), -- the URL
  name             TEXT NOT NULL,
  type             TEXT NOT NULL CHECK (type IN ('seasonal', 'normal')),
  summary          TEXT NOT NULL DEFAULT '',
  description      TEXT NOT NULL DEFAULT '', -- plain text; blank lines separate paragraphs
  price_cents      INTEGER NOT NULL CHECK (price_cents > 0), -- for products with sizes, the "from" price
  shipping_cents   INTEGER CHECK (shipping_cents IS NULL OR shipping_cents >= 0), -- NULL = site default
  sort_order       INTEGER NOT NULL DEFAULT 100,
  hidden           INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)),
  length_cm        REAL CHECK (length_cm IS NULL OR length_cm > 0),
  width_cm         REAL CHECK (width_cm IS NULL OR width_cm > 0),
  height_cm        REAL CHECK (height_cm IS NULL OR height_cm > 0),
  diameter_cm      REAL CHECK (diameter_cm IS NULL OR diameter_cm > 0),
  dimensions_note  TEXT,
  print_time_hours REAL CHECK (print_time_hours IS NULL OR print_time_hours > 0),
  includes         TEXT,
  care_note        TEXT,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by       TEXT
);

CREATE TABLE product_images (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  product_slug TEXT NOT NULL REFERENCES products (slug) ON DELETE CASCADE,
  key          TEXT NOT NULL, -- R2 object key
  thumb_key    TEXT,          -- small version for cards and search; NULL = use the full image
  position     INTEGER NOT NULL
);
CREATE INDEX idx_product_images_product ON product_images (product_slug, position);

CREATE TABLE product_colours (
  product_slug TEXT NOT NULL REFERENCES products (slug) ON DELETE CASCADE,
  colour_id    TEXT NOT NULL REFERENCES colours (id) ON DELETE RESTRICT, -- a colour in use can't be deleted
  position     INTEGER NOT NULL,
  PRIMARY KEY (product_slug, colour_id)
);

CREATE TABLE product_sizes (
  product_slug     TEXT NOT NULL REFERENCES products (slug) ON DELETE CASCADE,
  id               TEXT NOT NULL,
  name             TEXT NOT NULL,
  price_cents      INTEGER NOT NULL CHECK (price_cents > 0),
  height_cm        REAL CHECK (height_cm IS NULL OR height_cm > 0),
  print_time_hours REAL CHECK (print_time_hours IS NULL OR print_time_hours > 0),
  position         INTEGER NOT NULL,
  PRIMARY KEY (product_slug, id)
);

-- one row; the JSON is validated by siteSchema
CREATE TABLE site_settings (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  data       TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by TEXT
);
