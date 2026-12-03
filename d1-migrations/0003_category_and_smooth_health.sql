-- Add category_health and source_health_smooth tables for upstream v0.7.9 IStorage support

CREATE TABLE IF NOT EXISTS category_health (
  category_query TEXT NOT NULL,
  bucket_date TEXT NOT NULL,
  ok_count INTEGER NOT NULL DEFAULT 0,
  empty_count INTEGER NOT NULL DEFAULT 0,
  error_count INTEGER NOT NULL DEFAULT 0,
  latency_ms_sum REAL NOT NULL DEFAULT 0,
  latency_samples INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (category_query, bucket_date)
);
CREATE INDEX IF NOT EXISTS idx_category_health_bucket
  ON category_health (bucket_date);

CREATE TABLE IF NOT EXISTS source_health_smooth (
  source TEXT NOT NULL,
  bucket_date TEXT NOT NULL,
  reporter TEXT NOT NULL,
  route_mode TEXT NOT NULL,
  media_type TEXT NOT NULL,
  watch_ms INTEGER NOT NULL DEFAULT 0,
  stall_ms INTEGER NOT NULL DEFAULT 0,
  stall_count INTEGER NOT NULL DEFAULT 0,
  unknown_ms INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (source, bucket_date, reporter, route_mode, media_type)
);
CREATE INDEX IF NOT EXISTS idx_source_health_smooth_bucket
  ON source_health_smooth (bucket_date);

ALTER TABLE source_health_play ADD COLUMN probe_success_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE source_health_play ADD COLUMN probe_failure_count INTEGER NOT NULL DEFAULT 0;
