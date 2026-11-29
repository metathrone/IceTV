CREATE TABLE IF NOT EXISTS user_access (
  username TEXT PRIMARY KEY,
  role VARCHAR(16) NOT NULL DEFAULT 'user',
  banned INTEGER NOT NULL DEFAULT 0,
  enabled_apis TEXT NULL,
  updated_at BIGINT NOT NULL,
  CHECK (banned IN (0, 1))
);

CREATE TABLE IF NOT EXISTS user_group_members (
  username TEXT NOT NULL,
  group_name TEXT NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY (username, group_name)
);

CREATE INDEX IF NOT EXISTS idx_user_access_role ON user_access(role, username);
CREATE INDEX IF NOT EXISTS idx_user_access_banned ON user_access(banned, username);
CREATE INDEX IF NOT EXISTS idx_user_group_members_group ON user_group_members(group_name, username);

CREATE TABLE IF NOT EXISTS user_annual_recaps (
  username TEXT NOT NULL,
  year INTEGER NOT NULL,
  time_zone VARCHAR(64) NOT NULL,
  hide_rhythm INTEGER NOT NULL,
  report_json TEXT NOT NULL,
  published_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (username, year)
);

CREATE TABLE IF NOT EXISTS user_profiles (
  username TEXT NOT NULL PRIMARY KEY,
  profile_id VARCHAR(12) NOT NULL UNIQUE,
  nickname VARCHAR(64),
  nickname_norm VARCHAR(64) UNIQUE,
  avatar_seed VARCHAR(24),
  favorites_public INTEGER NOT NULL DEFAULT 0,
  bio VARCHAR(240),
  watch_time_public INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS user_profile_showcase (
  username TEXT NOT NULL,
  position INTEGER NOT NULL,
  favorite_key TEXT NOT NULL,
  PRIMARY KEY (username, position),
  UNIQUE (username, favorite_key)
);

CREATE TABLE IF NOT EXISTS user_follows (
  follower TEXT NOT NULL,
  followee TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (follower, followee)
);

CREATE TABLE IF NOT EXISTS video_review_likes (
  author TEXT NOT NULL,
  title_norm TEXT NOT NULL,
  year VARCHAR(16) NOT NULL,
  liker TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (author, title_norm, year, liker)
);

CREATE TABLE IF NOT EXISTS video_review_reports (
  author TEXT NOT NULL,
  title_norm TEXT NOT NULL,
  year VARCHAR(16) NOT NULL,
  reporter TEXT NOT NULL,
  reason VARCHAR(16) NOT NULL,
  detail VARCHAR(200) NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (author, title_norm, year, reporter)
);

CREATE INDEX IF NOT EXISTS idx_user_follows_followee ON user_follows (followee);
CREATE INDEX IF NOT EXISTS idx_follow_notifications ON user_follows (followee, created_at, follower);
CREATE INDEX IF NOT EXISTS idx_like_notifications ON video_review_likes (author, created_at, title_norm, year);
CREATE INDEX IF NOT EXISTS idx_review_likes ON video_review_likes (liker);
CREATE INDEX IF NOT EXISTS idx_review_reports ON video_review_reports (created_at);

CREATE TABLE IF NOT EXISTS video_review_replies (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  author TEXT NOT NULL,
  title_norm TEXT NOT NULL,
  year VARCHAR(16) NOT NULL,
  username TEXT NOT NULL,
  reply_to TEXT,
  content VARCHAR(300) NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS video_review_reply_reports (
  reply_id VARCHAR(36) NOT NULL,
  reporter TEXT NOT NULL,
  reason VARCHAR(16) NOT NULL,
  detail VARCHAR(200) NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (reply_id, reporter)
);

CREATE INDEX IF NOT EXISTS idx_reply_author_recipient ON video_review_replies (author, reply_to, created_at, id);
CREATE INDEX IF NOT EXISTS idx_review_replies_target ON video_review_replies (author, title_norm, year, created_at, id);
CREATE INDEX IF NOT EXISTS idx_review_replies_recipient ON video_review_replies (reply_to, created_at, id);
CREATE INDEX IF NOT EXISTS idx_review_replies_user ON video_review_replies (username);
