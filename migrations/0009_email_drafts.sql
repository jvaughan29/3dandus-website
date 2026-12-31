CREATE TABLE email_drafts (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  subject             TEXT NOT NULL DEFAULT '',
  preview_text        TEXT NOT NULL DEFAULT '',
  hero_image_key      TEXT,
  body_markdown       TEXT NOT NULL DEFAULT '',
  product_slugs       TEXT NOT NULL DEFAULT '[]',
  cta_label           TEXT NOT NULL DEFAULT '',
  cta_url             TEXT NOT NULL DEFAULT '',
  status              TEXT NOT NULL DEFAULT 'draft',
  resend_broadcast_id TEXT,
  scheduled_at        TEXT,
  sent_at             TEXT,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by          TEXT NOT NULL
);

UPDATE site_settings
SET data = json_set(
  data,
  '$.newsletter',
  json('{"enabled":true,"heading":"First to know about new prints & seasonal drops","intro":"Occasional emails when new designs, colours or seasonal pieces land. Unsubscribe anytime."}')
)
WHERE id = 1 AND json_type(data, '$.newsletter') IS NULL;
