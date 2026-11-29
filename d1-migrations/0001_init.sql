CREATE TABLE IF NOT EXISTS users (
        username TEXT PRIMARY KEY,
        password TEXT NOT NULL,
        password_set INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS play_records (
        username TEXT NOT NULL,
        record_key TEXT NOT NULL,
        record_json TEXT NOT NULL,
        PRIMARY KEY (username, record_key)
      );

      CREATE TABLE IF NOT EXISTS favorites (
        username TEXT NOT NULL,
        favorite_key TEXT NOT NULL,
        favorite_json TEXT NOT NULL,
        title_norm TEXT,
        year_norm TEXT,
        year_number REAL,
        search_text TEXT,
        saved_at REAL,
        watch_status TEXT,
        watched_at REAL,
        library_valid INTEGER NOT NULL DEFAULT 0,
        projection_version INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (username, favorite_key)
      );

      CREATE INDEX IF NOT EXISTS idx_records_metadata_work ON play_records(record_key, username);
      CREATE INDEX IF NOT EXISTS idx_favorites_metadata_work ON favorites(favorite_key, username);

      CREATE TABLE IF NOT EXISTS user_danmaku (
      id TEXT NOT NULL PRIMARY KEY,
      episode_key TEXT NOT NULL,
      username TEXT NOT NULL,
      time_ms INTEGER NOT NULL,
      text TEXT NOT NULL,
      mode INTEGER NOT NULL,
      color TEXT NOT NULL,
      title VARCHAR(191) NOT NULL DEFAULT '',
      year VARCHAR(16) NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );
CREATE INDEX IF NOT EXISTS idx_user_danmaku_episode_key ON user_danmaku (episode_key);
CREATE INDEX IF NOT EXISTS idx_user_danmaku_username ON user_danmaku (username);
      CREATE TABLE IF NOT EXISTS video_reviews (
        username TEXT NOT NULL,
        title_norm TEXT NOT NULL,
        year TEXT NOT NULL,
        review_json TEXT NOT NULL,
        is_public INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        first_published_at INTEGER,
        PRIMARY KEY (username, title_norm, year)
      );
      CREATE INDEX IF NOT EXISTS idx_video_reviews_work ON video_reviews (title_norm, is_public, updated_at);
      CREATE INDEX IF NOT EXISTS idx_video_reviews_public ON video_reviews (is_public, updated_at);

      CREATE INDEX IF NOT EXISTS idx_favorites_saved ON favorites(username, saved_at, favorite_key);
      CREATE INDEX IF NOT EXISTS idx_favorites_work ON favorites(username, title_norm, year_norm);
      CREATE INDEX IF NOT EXISTS idx_favorites_projection ON favorites(projection_version);

      CREATE TABLE IF NOT EXISTS oauth_identities (
  provider VARCHAR(32) NOT NULL,
  provider_user_id VARCHAR(191) NOT NULL,
  username VARCHAR(191) NOT NULL,
  provider_username VARCHAR(191) NOT NULL,
  auto_created INTEGER NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (provider, provider_user_id),
  UNIQUE (provider, username)
);
      CREATE TABLE IF NOT EXISTS search_history (
        username TEXT NOT NULL,
        keyword TEXT NOT NULL,
        sort_index INTEGER NOT NULL,
        PRIMARY KEY (username, keyword)
      );

      CREATE TABLE IF NOT EXISTS skip_configs (
        username TEXT NOT NULL,
        config_key TEXT NOT NULL,
        config_json TEXT NOT NULL,
        PRIMARY KEY (username, config_key)
      );

      CREATE TABLE IF NOT EXISTS playback_sessions (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        source TEXT NOT NULL,
        video_id TEXT NOT NULL,
        episode_index INTEGER NOT NULL,
        title TEXT NOT NULL,
        source_name TEXT NOT NULL,
        cover TEXT NOT NULL,
        year TEXT NOT NULL,
        started_at INTEGER NOT NULL,
        ended_at INTEGER NOT NULL,
        watch_seconds INTEGER NOT NULL,
        last_position INTEGER NOT NULL,
        total_time INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        measurement_version INTEGER NOT NULL DEFAULT 1
      );

        CREATE TABLE IF NOT EXISTS user_watch_totals (
          username TEXT PRIMARY KEY, counted_ms INTEGER NOT NULL, updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS user_level_events (
          username TEXT NOT NULL, level INTEGER NOT NULL, reached_at INTEGER NOT NULL,
          source TEXT NOT NULL, video_id TEXT NOT NULL, title TEXT NOT NULL, year TEXT NOT NULL,
          episode_index INTEGER NOT NULL, PRIMARY KEY (username, level)
        );
        CREATE TABLE IF NOT EXISTS playback_watch_buckets (
          username TEXT NOT NULL, session_id TEXT NOT NULL, bucket_start INTEGER NOT NULL,
          watch_ms INTEGER NOT NULL, PRIMARY KEY (username, session_id, bucket_start)
        );
        CREATE INDEX IF NOT EXISTS idx_watch_buckets_user_time ON playback_watch_buckets(username, bucket_start);
        CREATE TABLE IF NOT EXISTS watch_history (
          username TEXT NOT NULL, id TEXT NOT NULL, source TEXT NOT NULL, video_id TEXT NOT NULL,
          title TEXT NOT NULL, source_name TEXT NOT NULL, cover TEXT NOT NULL, year TEXT NOT NULL,
          episode_index INTEGER NOT NULL, total_episodes INTEGER NOT NULL,
          group_label TEXT, group_index INTEGER, group_total INTEGER,
          position REAL NOT NULL, duration REAL NOT NULL,
          first_watched_at INTEGER NOT NULL, last_watched_at INTEGER NOT NULL,
          PRIMARY KEY (username, id), UNIQUE (username, source, video_id)
        );
        CREATE INDEX IF NOT EXISTS idx_watch_history_page ON watch_history(username, last_watched_at, id);

      CREATE INDEX IF NOT EXISTS idx_playback_sessions_user_started_at
        ON playback_sessions (username, started_at);

      CREATE INDEX IF NOT EXISTS idx_playback_sessions_user_video
        ON playback_sessions (username, source, video_id);

      CREATE INDEX IF NOT EXISTS idx_playback_sessions_started_at
        ON playback_sessions (started_at);

      CREATE INDEX IF NOT EXISTS idx_playback_sessions_updated_at
        ON playback_sessions (updated_at);

      CREATE TABLE IF NOT EXISTS admin_config (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        config_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS user_message_state (
        username TEXT PRIMARY KEY,
        state_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS user_login_activity (
        username TEXT PRIMARY KEY,
        last_login_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS config_subscription (
        id INTEGER PRIMARY KEY CHECK (id = 1), url TEXT NOT NULL,
        auto_update INTEGER NOT NULL, last_check TEXT NOT NULL, config_file TEXT NOT NULL,
        failure_since TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS live_source_state (
        source_key TEXT PRIMARY KEY, channel_number INTEGER NOT NULL, updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS announcements (
        id TEXT PRIMARY KEY COLLATE BINARY,
        content TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        published_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_announcements_published ON announcements(published_at, id);

      CREATE TABLE IF NOT EXISTS invite_codes (
        code TEXT PRIMARY KEY COLLATE BINARY,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        created_by TEXT NOT NULL,
        max_uses INTEGER,
        used_count INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_invite_codes_created ON invite_codes(created_at, code);
      CREATE INDEX IF NOT EXISTS idx_invite_codes_active ON invite_codes(expires_at, max_uses, used_count);

      CREATE TABLE IF NOT EXISTS invite_code_redemptions (
        username TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        redeemed_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_invite_code_redemptions_code ON invite_code_redemptions(code);

      CREATE TABLE IF NOT EXISTS source_route_stats (
        source TEXT NOT NULL,
        route_mode TEXT NOT NULL,
        bucket_date TEXT NOT NULL,
        success_count INTEGER NOT NULL DEFAULT 0,
        failure_count INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (source, route_mode, bucket_date)
      );

      CREATE INDEX IF NOT EXISTS idx_source_route_stats_bucket
        ON source_route_stats (bucket_date);

      CREATE TABLE IF NOT EXISTS source_proxy_failures (
        source TEXT NOT NULL,
        bucket_date TEXT NOT NULL,
        reason TEXT NOT NULL,
        failure_count INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (source, bucket_date, reason)
      );
      CREATE INDEX IF NOT EXISTS idx_source_proxy_failures_bucket
        ON source_proxy_failures (bucket_date);

      CREATE TABLE IF NOT EXISTS source_health_search (
        source TEXT NOT NULL,
        bucket_date TEXT NOT NULL,
        ok_count INTEGER NOT NULL DEFAULT 0,
        empty_count INTEGER NOT NULL DEFAULT 0,
        error_count INTEGER NOT NULL DEFAULT 0,
        latency_ms_sum REAL NOT NULL DEFAULT 0,
        latency_samples INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (source, bucket_date)
      );
      CREATE INDEX IF NOT EXISTS idx_source_health_search_bucket
        ON source_health_search (bucket_date);

      CREATE TABLE IF NOT EXISTS source_health_play (
        source TEXT NOT NULL,
        bucket_date TEXT NOT NULL,
        reporter TEXT NOT NULL,
        success_count INTEGER NOT NULL DEFAULT 0,
        failure_count INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (source, bucket_date, reporter)
      );
      CREATE INDEX IF NOT EXISTS idx_source_health_play_bucket
        ON source_health_play (bucket_date);

      CREATE TABLE IF NOT EXISTS user_danmaku_episodes (
        username TEXT NOT NULL,
        scope_key TEXT NOT NULL,
        episode_id INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (username, scope_key)
      );

      CREATE TABLE IF NOT EXISTS user_danmaku_settings (
        username TEXT PRIMARY KEY,
        enabled INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS shared_resource_usage (
        resource_key TEXT PRIMARY KEY,
        used INTEGER NOT NULL,
        reset_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_resource_usage_expiry ON shared_resource_usage (reset_at);
      CREATE TABLE IF NOT EXISTS shared_resource_leases (
        resource_key TEXT NOT NULL,
        token TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        PRIMARY KEY (resource_key, token)
      );
      CREATE INDEX IF NOT EXISTS idx_resource_lease_expiry ON shared_resource_leases (expires_at);

      CREATE TABLE IF NOT EXISTS shared_cache (
        cache_key TEXT PRIMARY KEY,
        value_text TEXT NOT NULL,
        value_bytes INTEGER NULL,
        fresh_until INTEGER NOT NULL,
        stale_until INTEGER NOT NULL,
        lease_token TEXT,
        lease_until INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_shared_cache_expiry
        ON shared_cache (stale_until, lease_until);

      CREATE INDEX IF NOT EXISTS idx_shared_cache_updated_at
        ON shared_cache (updated_at);

CREATE INDEX IF NOT EXISTS idx_shared_cache_budget
        ON shared_cache (updated_at, cache_key, lease_until, value_bytes);

CREATE TABLE IF NOT EXISTS user_lists (id VARCHAR(36) PRIMARY KEY, username VARCHAR(191) NOT NULL, name VARCHAR(30) NOT NULL, description VARCHAR(200) NOT NULL, is_public INTEGER NOT NULL, item_count INTEGER NOT NULL, like_count INTEGER NOT NULL DEFAULT 0, view_count INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS user_list_items (id VARCHAR(36) PRIMARY KEY, list_id VARCHAR(36) NOT NULL, title VARCHAR(300) NOT NULL, year VARCHAR(16) NOT NULL, title_norm VARCHAR(300) NOT NULL, cover TEXT NOT NULL, source VARCHAR(191) NOT NULL, source_id VARCHAR(300), search_title VARCHAR(300) NOT NULL, position INTEGER NOT NULL, added_at INTEGER NOT NULL, UNIQUE (list_id, title_norm, year));

CREATE TABLE IF NOT EXISTS list_likes (list_id VARCHAR(36) NOT NULL, username VARCHAR(191) NOT NULL, list_name VARCHAR(30) NOT NULL DEFAULT '', created_at INTEGER NOT NULL, PRIMARY KEY (list_id, username));

CREATE TABLE IF NOT EXISTS work_completions (username VARCHAR(191) NOT NULL, title_norm VARCHAR(300) NOT NULL, year VARCHAR(16) NOT NULL, celebrated_at INTEGER NOT NULL, PRIMARY KEY (username, title_norm, year));

CREATE TABLE IF NOT EXISTS time_capsules (id VARCHAR(36) PRIMARY KEY, username VARCHAR(191) NOT NULL, title VARCHAR(300) NOT NULL, title_norm VARCHAR(300) NOT NULL, year VARCHAR(16) NOT NULL, cover TEXT NOT NULL, source VARCHAR(191) NOT NULL, video_id VARCHAR(300) NOT NULL, content TEXT NOT NULL, rating_then REAL, created_at INTEGER NOT NULL, deliver_at INTEGER NOT NULL, opened_at INTEGER);

CREATE TABLE IF NOT EXISTS user_notice_events (id VARCHAR(36) PRIMARY KEY, recipient_username TEXT NOT NULL, event_key VARCHAR(64) NOT NULL, kind VARCHAR(32) NOT NULL, action VARCHAR(32) NOT NULL, payload_json TEXT NOT NULL, created_at BIGINT NOT NULL, UNIQUE (recipient_username, event_key));
