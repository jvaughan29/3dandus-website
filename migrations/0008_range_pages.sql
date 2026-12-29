-- Add explicit range page settings with defaults if missing.
UPDATE site_settings
SET data = json_set(data, '$.rangePages', json('{"coreEnabled":true,"seasonalEnabled":true}'))
WHERE id = 1 AND json_type(data, '$.rangePages') IS NULL;

-- Add homepage range buttons toggle with default true if missing.
UPDATE site_settings
SET data = json_set(data, '$.home.showRangeButtons', json('true'))
WHERE id = 1 AND json_type(data, '$.home.showRangeButtons') IS NULL;

-- Remove legacy /products listing links from nav (Core now comes from rangePages).
UPDATE site_settings
SET data = json_set(
  data,
  '$.nav',
  COALESCE(
    (
      SELECT json_group_array(json(value))
      FROM json_each(site_settings.data, '$.nav')
      WHERE rtrim(COALESCE(json_extract(value, '$.href'), ''), '/') != '/products'
        AND (
          json_type(site_settings.data, '$.url') != 'text'
          OR rtrim(COALESCE(json_extract(value, '$.href'), ''), '/') != rtrim(json_extract(site_settings.data, '$.url'), '/') || '/products'
        )
    ),
    json('[]')
  )
)
WHERE id = 1 AND json_type(data, '$.nav') = 'array';
