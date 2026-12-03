import 'server-only';

import { randomUUID } from 'crypto';

import type { InviteCode } from '@/features/admin/services/inviteCodes';
import {
  type AdminUserRow,
  type AdminUserStorageQuery,
  adminUserPage,
  adminUserStatements,
} from '@/features/admin/services/userQueryStorage';
import {
  type TrackingCalendarRow,
  trackingCalendarItems,
  trackingCalendarSql,
} from '@/features/continue-watching/lib/tracking-calendar-storage';
import {
  favoriteMessageQueries,
  favoriteMessagesFromRows,
  favoriteReadStatement,
  favoriteTrackingStatement,
} from '@/features/favorites/lib/favorite-tracking';
import {
  applyFavoriteStatus,
  batchSelection,
  mergeFavorite,
  mergeSelection,
  workSelection,
} from '@/features/favorites/lib/library-mutations';
import type {
  FavoriteBatchInput,
  FavoriteWorkQuery,
} from '@/features/favorites/lib/library-query';
import type { FavoriteLibraryQuery } from '@/features/favorites/lib/library-query';
import { libraryItem } from '@/features/favorites/lib/library-storage';
import {
  type LibraryCountsRow,
  type LibraryRow,
  buildLibraryPage,
  favoriteProjection,
  libraryStatements,
} from '@/features/favorites/lib/library-storage';
import {
  type ListPlan,
  type ListRow,
  ListPlans,
} from '@/features/lists/lib/list-storage';
import { annualActivityPlan } from '@/features/playback-stats/lib/annual-activity-storage';
import {
  PLAYBACK_RETENTION_BATCH_SIZE,
  runPlaybackRetention,
} from '@/features/playback-stats/lib/retention';
import {
  type AggregatedSourceUsageRow,
  type PlaybackSourceUsage,
  sourceUsageFromAggregates,
  sourceUsageSql,
} from '@/features/playback-stats/lib/source-usage';
import { SEARCH_HISTORY_LIMIT } from '@/features/search/lib/searchQuery';
import { ViewingHappinessPlans } from '@/features/time-capsule/storage';
import {
  type AnnouncementRow,
  ANNOUNCEMENT_INSERT_SQL,
  ANNOUNCEMENT_LIST_SQL,
  announcementUpdateQuery,
  publishedAnnouncementQuery,
  readAnnouncement,
} from '@/lib/announcement-storage';
import {
  type ConfigStateUpdate,
  type ConfigSubscription,
  sameSubscription,
} from '@/lib/config-state';
import {
  buildMetadataRefreshPage,
  metadataRefreshPageQuery,
} from '@/lib/cron/metadata-candidates';
import { D1ConfigStateStore } from '@/lib/d1-config-state-store';
import { D1InviteCodeStore } from '@/lib/d1-invite-code-store';
import { D1ResourceStore } from '@/lib/d1-resource-store';
import { D1UserAccess } from '@/lib/d1-user-access';
import {
  type InviteCodePurge,
  type InviteCodeQuery,
} from '@/lib/invite-code-storage';
import { readMessageSourceSummary } from '@/lib/message-source-summary';
import {
  type OAuthBindResult,
  type OAuthIdentity,
  OAUTH_INSERT,
  oauthIdentityParams,
  readOAuthIdentity,
} from '@/lib/oauth-identity';
import {
  type PlayRecordTitleRow,
  findDuplicatePlayRecordKeys,
  findLatestPlayRecordKeyByTitle,
  prepareDuplicatePlayRecordMerge,
} from '@/lib/play-record-title';
import { SHELVED_PLAY_RECORD_AGE_MS } from '@/lib/play-records';
import {
  newProfileId,
  NicknameTakenError,
  ReviewSocialStorage,
  updateUserProfilePlan,
} from '@/lib/review-social-storage';
import {
  type SharedCacheMetadata,
  pruneSharedCacheBatches,
  SHARED_CACHE_MAX_ENTRIES,
} from '@/lib/shared-cache-maintenance';
import {
  SOURCE_PLAY_FAILURE_SQL,
  SOURCE_PLAY_SUCCESS_SQL,
} from '@/lib/source-quality-policy';
import {
  canManageUserAccess,
  removedAccessReferences,
} from '@/lib/user-access';
import {
  StoredUserDanmaku,
  storedUserDanmaku,
  USER_DANMAKU_INSERT,
  USER_DANMAKU_PROJECTION,
  userDanmakuPageSql,
  userDanmakuValues,
} from '@/lib/user-danmaku-storage';
import { mergeUserMessageState } from '@/lib/user-message-state';
import { configPermissionsChanged } from '@/lib/user-notice';
import {
  type NoticeMutation,
  configPermissionChanges,
  noticeInsert,
  NoticeModeration,
  pendingPermissionNotices,
  pendingPermissionNoticesQuery,
  permissionNoticeWrite,
  UserNoticeStorage,
} from '@/lib/user-notice-storage';
import { validateNickname } from '@/lib/user-profile';
import {
  publicReview,
  reviewPage,
  reviewPageParams,
  reviewSql,
  VideoReviewRow,
} from '@/lib/video-reviews';
import { WATCH_LEVEL_BUCKET_CAP_MS, watchLevelForMs } from '@/lib/watch-level';
import type { WatchLevelEventRow } from '@/lib/watch-level-storage';
import {
  levelEventValues,
  levelUpForDelta,
  mapWatchLevelEvent,
  newlyReachedLevels,
  WATCH_LEVEL_EVENT_INSERT,
} from '@/lib/watch-level-storage';
import type {
  WatchLevelResponse,
  WatchLevelUp,
  WatchSessionSaveResult,
} from '@/lib/watch-level-types';
import { AdminConfig } from '@/types/admin';

import { D1Runner } from './d1-client';
import { hashPassword, verifyPassword } from './password';
import {
  ANNUAL_BUCKETS_SQL,
  ANNUAL_EARLIEST_SQL,
  ANNUAL_MESSAGE_EXISTS_SQL,
  ANNUAL_SESSIONS_SQL,
} from './playback-annual-storage';
import {
  buildPlaybackSearchLikePattern,
  normalizePlaybackSearchKeyword,
} from './playback-query';
import {
  buildShelvedPlayRecordWhere,
  buildTrackingSql,
  SQLITE_TRACKING_DIALECT,
} from './tracking-sql';
import {
  AdminVideoReviewPage,
  CategoryHealthRow,
  Favorite,
  IStorage,
  MetadataRecordPage,
  PlaybackAnnualData,
  PlaybackPeriodSession,
  PlaybackSession,
  PlaybackWatchBucket,
  PlaybackWatchTotals,
  PlayRecord,
  PlayRecordPage,
  PlayRecordTitleLookupOptions,
  SharedCacheRecord,
  SiteAnnouncement,
  SkipConfig,
  SOURCE_ROUTE_STAT_STORAGE_MODES,
  SourceHealthSearchDaily,
  SourceHealthSearchDelta,
  SourcePlayReporterDaily,
  SourcePlayReporterSummary,
  SourcePlayReportInput,
  SourceProxyFailureDelta,
  SourceProxyFailureItem,
  SourceRouteStatInput,
  SourceRouteStatsBucket,
  SourceRouteStatsItem,
  SourceSmoothBreakdownItem,
  SourceSmoothReporterDaily,
  SourceSmoothReportInput,
  UserMessageState,
  UserMessageStateUpdate,
  VideoReview,
  WatchHistoryEntry,
  WatchHistoryQuery,
  WatchHistoryWrite,
  WorkReviewSummary,
} from './types';
import { assertValidUsernameFormat, normalizeUsername } from './username';

const REVIEW_SQL = reviewSql('sqlite');

const {
  createdAt: SQLITE_TRACKING_CREATED_AT,
  updatedWhere: SQLITE_UPDATED_TRACKING_WHERE,
  unreadWhere: SQLITE_UNREAD_TRACKING_WHERE,
} = buildTrackingSql(SQLITE_TRACKING_DIALECT);

const SQLITE_STALE_PLAY_RECORD_WHERE = `
  CASE
    WHEN json_valid(record_json) = 0 THEN 1
    WHEN json_type(record_json, '$.metadata_checked_at') IS NULL THEN 1
    WHEN json_type(record_json, '$.metadata_checked_at') NOT IN ('integer', 'real') THEN 1
    WHEN CAST(json_extract(record_json, '$.metadata_checked_at') AS REAL) <= ? THEN 1
    WHEN CAST(json_extract(record_json, '$.metadata_checked_at') AS REAL) > ? THEN 1
    ELSE 0
  END = 1`;

const SQLITE_STALE_FAVORITE_WHERE = `
  CASE
    WHEN json_valid(favorite_json) = 0 THEN 1
    WHEN json_type(favorite_json, '$.metadata_checked_at') IS NULL THEN 1
    WHEN json_type(favorite_json, '$.metadata_checked_at') NOT IN ('integer', 'real') THEN 1
    WHEN CAST(json_extract(favorite_json, '$.metadata_checked_at') AS REAL) <= ? THEN 1
    WHEN CAST(json_extract(favorite_json, '$.metadata_checked_at') AS REAL) > ? THEN 1
    ELSE 0
  END = 1`;

const SQLITE_NON_LIVE_FAVORITE_WHERE = `
  CASE
    WHEN json_valid(favorite_json) = 0 THEN 1
    WHEN json_extract(favorite_json, '$.origin') = 'live' THEN 0
    ELSE 1
  END = 1`;

function isSqliteUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  return (
    code === 'SQLITE_CONSTRAINT_PRIMARYKEY' ||
    code === 'SQLITE_CONSTRAINT_UNIQUE' ||
    (typeof message === 'string' && /unique constraint failed/i.test(message))
  );
}

type PlaybackWatchTotalsRow = {
  total_watch_seconds: number | null;
  period_watch_seconds: number | null;
};

type SourceRouteStatsRow = {
  source: string;
  route_mode: string;
  success_count: number | null;
  failure_count: number | null;
};

function parseJsonValue<T>(raw: string | null | undefined): T | null {
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function buildPlayRecordPage(
  rows: Array<{ record_key: string; record_json: string }>,
  total: number,
  limit: number,
): PlayRecordPage {
  const pageRows = rows.slice(0, limit);
  const items: Record<string, PlayRecord> = {};
  for (const row of pageRows) {
    const parsed = parseJsonValue<PlayRecord>(row.record_json);
    if (parsed) items[row.record_key] = parsed;
  }
  const lastRow = pageRows.at(-1);
  const lastRecord = lastRow ? items[lastRow.record_key] : null;
  return {
    items,
    total,
    nextCursor:
      rows.length > limit && lastRow && lastRecord
        ? `${lastRecord.save_time}|${lastRow.record_key}`
        : null,
  };
}

function buildTrackingPlayRecordPage(
  rows: Array<{ record_key: string; record_json: string }>,
  total: number,
  limit: number,
): PlayRecordPage {
  const pageRows = rows.slice(0, limit);
  const items: Record<string, PlayRecord> = {};
  for (const row of pageRows) {
    const parsed = parseJsonValue<PlayRecord>(row.record_json);
    if (parsed) items[row.record_key] = parsed;
  }
  const lastRow = pageRows.at(-1);
  const lastRecord = lastRow ? items[lastRow.record_key] : null;
  const lastCreatedAt = lastRecord
    ? lastRecord.update_detected_at ||
      lastRecord.metadata_checked_at ||
      lastRecord.save_time
    : null;
  return {
    items,
    total,
    nextCursor:
      rows.length > limit && lastRow && lastCreatedAt !== null
        ? `${lastCreatedAt}|${lastRow.record_key}`
        : null,
  };
}

function buildMetadataRecordPage<T>(
  rows: Array<{ record_key: string; record_json: string }>,
  limit: number,
): MetadataRecordPage<T> {
  const pageRows = rows.slice(0, limit);
  const items = pageRows.flatMap((row) => {
    const parsed = parseJsonValue<T>(row.record_json);
    return !parsed
      ? []
      : [{ key: row.record_key, item: parsed, snapshot: row.record_json }];
  });
  const lastRow = pageRows.at(-1);

  return {
    items,
    nextCursor: rows.length > limit && lastRow ? lastRow.record_key : null,
  };
}

function buildMetadataFavoritePage(
  rows: Array<{ favorite_key: string; favorite_json: string }>,
  limit: number,
): MetadataRecordPage<Favorite> {
  const pageRows = rows.slice(0, limit);
  const items = pageRows.flatMap((row) => {
    const parsed = parseJsonValue<Favorite>(row.favorite_json);
    return !parsed
      ? []
      : [
          {
            key: row.favorite_key,
            item: parsed,
            snapshot: row.favorite_json,
          },
        ];
  });
  const lastRow = pageRows.at(-1);

  return {
    items,
    nextCursor: rows.length > limit && lastRow ? lastRow.favorite_key : null,
  };
}

export class D1Storage implements IStorage {
  private readonly d1 = new D1Runner();
  private readonly inviteCodes = new D1InviteCodeStore(this.d1);
  private readonly configState = new D1ConfigStateStore(this.d1);
  private readonly userAccess = new D1UserAccess(this.d1);
  private resourceStore?: D1ResourceStore;

  private stmt(sql: string) {
    return {
      get: <T = Record<string, unknown>>(...params: unknown[]) =>
        this.d1.get<T>(sql, ...params),
      all: <T = Record<string, unknown>>(...params: unknown[]) =>
        this.d1.all<T>(sql, ...params),
      run: (...params: unknown[]) => this.d1.run(sql, ...params),
    };
  }

  private readonly stmts = this.prepareStatements();

  constructor() {}

  get resources() {
    return (this.resourceStore ??= new D1ResourceStore(this.d1));
  }

  async getWatchLevel(userName: string): Promise<WatchLevelResponse> {
    const username = normalizeUsername(userName);
    const row = (await this.d1.get(
      'SELECT counted_ms FROM user_watch_totals WHERE username = ?',
      username,
    )) as { counted_ms: number } | undefined;
    const countedMs = row?.counted_ms ?? 0;
    const events = (await this.d1.all(
      'SELECT * FROM user_level_events WHERE username = ? ORDER BY level',
      username,
    )) as WatchLevelEventRow[];
    return {
      level: watchLevelForMs(countedMs),
      countedMs,
      events: events.map(mapWatchLevelEvent),
    };
  }

  private _unused_getSharedResourceStore() {
    return (this.resourceStore ??= new D1ResourceStore(this.d1));
  }

  private async addWatchLevel(
    username: string,
    delta: number,
    session: Pick<
      PlaybackSession,
      'source' | 'video_id' | 'title' | 'year' | 'episode_index'
    >,
    reachedAt: number,
  ): Promise<WatchLevelUp> {
    if (delta <= 0) return null;
    const previous = (await this.d1.get(
      'SELECT counted_ms FROM user_watch_totals WHERE username = ?',
      username,
    )) as { counted_ms: number } | undefined;
    const before = previous?.counted_ms ?? 0;
    await this.d1
      .prepare(
        `INSERT INTO user_watch_totals (username, counted_ms, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(username) DO UPDATE SET counted_ms = counted_ms + excluded.counted_ms, updated_at = MAX(updated_at, excluded.updated_at)`,
      )
      .run(username, delta, reachedAt);
    for (const { level } of newlyReachedLevels(before, before + delta))
      await this.d1
        .prepare(
          WATCH_LEVEL_EVENT_INSERT + ' ON CONFLICT(username, level) DO NOTHING',
        )
        .run(...levelEventValues(username, level, reachedAt, session));
    return levelUpForDelta(before, delta);
  }

  private async insertUserProfile(
    username: string,
    nickname?: string,
  ): Promise<void> {
    const validated =
      nickname === undefined
        ? null
        : validateNickname(nickname, { allowReserved: true });
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        await this.d1
          .prepare(
            'INSERT INTO user_profiles (username, profile_id, nickname, nickname_norm, avatar_seed, favorites_public, updated_at) VALUES (?, ?, ?, ?, NULL, 0, ?)',
          )
          .run(
            username,
            newProfileId(),
            validated?.nickname ?? null,
            validated?.nicknameNorm ?? null,
            Date.now(),
          );
        return;
      } catch (error) {
        if (!isSqliteUniqueConstraintError(error)) throw error;
        if (
          validated &&
          (await this.d1.get(
            'SELECT username FROM user_profiles WHERE nickname_norm = ?',
            validated.nicknameNorm,
          ))
        )
          throw new NicknameTakenError();
      }
    }
    throw new Error('无法分配用户资料标识');
  }

  private prepareStatements() {
    return {
      // play_records
      getPlayRecord: this.stmt(
        'SELECT record_json FROM play_records WHERE username = ? AND record_key = ?',
      ),
      setPlayRecord: this.stmt(
        'INSERT OR REPLACE INTO play_records (username, record_key, record_json) VALUES (?, ?, ?)',
      ),
      setPlayRecordIfUnchanged: this.stmt(
        `UPDATE play_records
         SET record_json = ?
         WHERE username = ? AND record_key = ? AND record_json = ?`,
      ),
      getAllPlayRecords: this.stmt(
        'SELECT record_key, record_json FROM play_records WHERE username = ?',
      ),
      getStalePlayRecordPage: this.stmt(
        `SELECT record_key, record_json
         FROM play_records
         WHERE username = ?
           AND ${SQLITE_STALE_PLAY_RECORD_WHERE}
         ORDER BY record_key ASC
         LIMIT ?`,
      ),
      getStalePlayRecordPageAfter: this.stmt(
        `SELECT record_key, record_json
         FROM play_records
         WHERE username = ?
           AND record_key > ?
           AND ${SQLITE_STALE_PLAY_RECORD_WHERE}
         ORDER BY record_key ASC
         LIMIT ?`,
      ),
      getPlayRecordPage: this.stmt(
        `SELECT record_key, record_json
         FROM play_records
         WHERE username = ?
         ORDER BY CAST(json_extract(record_json, '$.save_time') AS INTEGER) DESC,
                  record_key DESC
         LIMIT ?`,
      ),
      getPlayRecordPageAfter: this.stmt(
        `SELECT record_key, record_json
         FROM play_records
         WHERE username = ?
           AND (
             CAST(json_extract(record_json, '$.save_time') AS INTEGER) < ?
             OR (
               CAST(json_extract(record_json, '$.save_time') AS INTEGER) = ?
               AND record_key < ?
             )
           )
         ORDER BY CAST(json_extract(record_json, '$.save_time') AS INTEGER) DESC,
                  record_key DESC
         LIMIT ?`,
      ),
      getUpdatedPlayRecordPage: this.stmt(
        `SELECT record_key, record_json
         FROM play_records
         WHERE username = ? AND ${SQLITE_UPDATED_TRACKING_WHERE}
         ORDER BY CAST(json_extract(record_json, '$.save_time') AS INTEGER) DESC,
                  record_key DESC
         LIMIT ?`,
      ),
      getUpdatedPlayRecordPageAfter: this.stmt(
        `SELECT record_key, record_json
         FROM play_records
         WHERE username = ? AND ${SQLITE_UPDATED_TRACKING_WHERE}
           AND (
             CAST(json_extract(record_json, '$.save_time') AS INTEGER) < ?
             OR (
               CAST(json_extract(record_json, '$.save_time') AS INTEGER) = ?
               AND record_key < ?
             )
           )
         ORDER BY CAST(json_extract(record_json, '$.save_time') AS INTEGER) DESC,
                  record_key DESC
         LIMIT ?`,
      ),
      countPlayRecords: this.stmt(
        'SELECT COUNT(*) AS count FROM play_records WHERE username = ?',
      ),
      getUnreadTrackingPlayRecordPage: this.stmt(
        `SELECT record_key, record_json
         FROM play_records
         WHERE username = ? AND ${SQLITE_UNREAD_TRACKING_WHERE}
         ORDER BY ${SQLITE_TRACKING_CREATED_AT} DESC, record_key DESC
         LIMIT ?`,
      ),
      getUnreadTrackingPlayRecordPageAfter: this.stmt(
        `SELECT record_key, record_json
         FROM play_records
         WHERE username = ?
           AND ${SQLITE_UNREAD_TRACKING_WHERE}
           AND (
             ${SQLITE_TRACKING_CREATED_AT} < ?
             OR (
               ${SQLITE_TRACKING_CREATED_AT} = ?
               AND record_key < ?
             )
           )
         ORDER BY ${SQLITE_TRACKING_CREATED_AT} DESC, record_key DESC
         LIMIT ?`,
      ),
      countUpdatedPlayRecords: this.stmt(
        `SELECT COUNT(*) AS count
         FROM play_records
         WHERE username = ? AND ${SQLITE_UPDATED_TRACKING_WHERE}`,
      ),
      countUnreadTrackingPlayRecords: this.stmt(
        `SELECT COUNT(*) AS count
         FROM play_records
         WHERE username = ? AND ${SQLITE_UNREAD_TRACKING_WHERE}`,
      ),
      deletePlayRecord: this.stmt(
        'DELETE FROM play_records WHERE username = ? AND record_key = ?',
      ),
      getVideoReview: this.stmt(REVIEW_SQL.own),
      getLatestVideoReview: this.stmt(REVIEW_SQL.latest),
      setVideoReview: this.stmt(`INSERT INTO video_reviews
        (username, title_norm, year, review_json, is_public, updated_at, first_published_at) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(username, title_norm, year) DO UPDATE SET
        review_json = json_set(excluded.review_json, '$.created_at', json_extract(video_reviews.review_json, '$.created_at')),
        first_published_at = COALESCE(video_reviews.first_published_at, excluded.first_published_at),
        is_public = excluded.is_public, updated_at = excluded.updated_at`),
      deleteVideoReview: this.stmt(REVIEW_SQL.delete),
      deleteVideoReviewsByUser: this.stmt(
        'DELETE FROM video_reviews WHERE username = ?',
      ),
      getAllVideoReviews: this.stmt(REVIEW_SQL.all),
      getPublicVideoReviewsForWork: this.stmt(REVIEW_SQL.work),
      getVideoReviewSummary: this.stmt(REVIEW_SQL.summary),
      getPublicVideoReviewPage: this.stmt(REVIEW_SQL.page),
      // favorites
      getFavorite: this.stmt(
        'SELECT favorite_json FROM favorites WHERE username = ? AND favorite_key = ?',
      ),
      setFavorite: this.stmt(
        'INSERT OR REPLACE INTO favorites (username, favorite_key, favorite_json, title_norm, year_norm, year_number, search_text, saved_at, library_valid, watch_status, watched_at, projection_version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ),
      setFavoriteIfUnchanged: this.stmt(
        `UPDATE favorites
         SET favorite_json = ?, title_norm = ?, year_norm = ?, year_number = ?, search_text = ?, saved_at = ?, library_valid = ?, watch_status = ?, watched_at = ?, projection_version = ?
         WHERE username = ? AND favorite_key = ? AND favorite_json = ?`,
      ),
      getAllFavorites: this.stmt(
        'SELECT favorite_key, favorite_json FROM favorites WHERE username = ?',
      ),
      getStaleFavoritePage: this.stmt(
        `SELECT favorite_key, favorite_json
         FROM favorites
         WHERE username = ?
           AND ${SQLITE_STALE_FAVORITE_WHERE}
           AND ${SQLITE_NON_LIVE_FAVORITE_WHERE}
             AND favorite_key NOT LIKE 'douban+%' AND favorite_key NOT LIKE 'bangumi+%'
         ORDER BY favorite_key ASC
         LIMIT ?`,
      ),
      getStaleFavoritePageAfter: this.stmt(
        `SELECT favorite_key, favorite_json
         FROM favorites
         WHERE username = ?
           AND favorite_key > ?
           AND ${SQLITE_STALE_FAVORITE_WHERE}
           AND ${SQLITE_NON_LIVE_FAVORITE_WHERE}
             AND favorite_key NOT LIKE 'douban+%' AND favorite_key NOT LIKE 'bangumi+%'
         ORDER BY favorite_key ASC
         LIMIT ?`,
      ),
      deleteFavorite: this.stmt(
        'DELETE FROM favorites WHERE username = ? AND favorite_key = ?',
      ),
      // users
      registerUser: this.stmt(
        'INSERT INTO users (username, password, password_set) VALUES (?, ?, ?)',
      ),
      getPassword: this.stmt('SELECT password FROM users WHERE username = ?'),
      updatePassword: this.stmt(
        'UPDATE users SET password = ? WHERE username = ?',
      ),
      checkUserExist: this.stmt(
        'SELECT 1 AS v FROM users WHERE username = ? LIMIT 1',
      ),
      deleteUserRow: this.stmt('DELETE FROM users WHERE username = ?'),
      getAllUsers: this.stmt(
        'SELECT username FROM users ORDER BY username ASC',
      ),
      // search_history
      getSearchHistory: this.stmt(
        'SELECT keyword FROM search_history WHERE username = ? ORDER BY sort_index ASC',
      ),
      deleteSearchHistoryAll: this.stmt(
        'DELETE FROM search_history WHERE username = ?',
      ),
      deleteSearchHistoryOne: this.stmt(
        'DELETE FROM search_history WHERE username = ? AND keyword = ?',
      ),
      deleteSearchHistoryKeyword: this.stmt(
        'DELETE FROM search_history WHERE username = ? AND keyword = ?',
      ),
      updateSearchHistoryIndex: this.stmt(
        'UPDATE search_history SET sort_index = sort_index + 1 WHERE username = ?',
      ),
      insertSearchHistory: this.stmt(
        'INSERT OR REPLACE INTO search_history (username, keyword, sort_index) VALUES (?, ?, ?)',
      ),
      deleteSearchHistoryOverflow: this.stmt(
        'DELETE FROM search_history WHERE username = ? AND sort_index >= ?',
      ),
      // skip_configs
      getSkipConfig: this.stmt(
        'SELECT config_json FROM skip_configs WHERE username = ? AND config_key = ?',
      ),
      setSkipConfig: this.stmt(
        'INSERT OR REPLACE INTO skip_configs (username, config_key, config_json) VALUES (?, ?, ?)',
      ),
      deleteSkipConfig: this.stmt(
        'DELETE FROM skip_configs WHERE username = ? AND config_key = ?',
      ),
      getAllSkipConfigs: this.stmt(
        'SELECT config_key, config_json FROM skip_configs WHERE username = ?',
      ),
      setPlaybackSession: this.stmt(
        `INSERT INTO playback_sessions (
          id, username, source, video_id, episode_index, title, source_name,
          cover, year, started_at, ended_at, watch_seconds, last_position,
          total_time, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          source = excluded.source,
          video_id = excluded.video_id,
          episode_index = excluded.episode_index,
          title = excluded.title,
          source_name = excluded.source_name,
          cover = excluded.cover,
          year = excluded.year,
          started_at = excluded.started_at,
          ended_at = excluded.ended_at,
          watch_seconds = MAX(playback_sessions.watch_seconds, excluded.watch_seconds),
          last_position = excluded.last_position,
          total_time = excluded.total_time,
          created_at = excluded.created_at,
          updated_at = excluded.updated_at
        WHERE playback_sessions.username = excluded.username AND playback_sessions.measurement_version = 1`,
      ),
      // admin_config
      getAdminConfig: this.stmt(
        'SELECT config_json FROM admin_config WHERE id = 1',
      ),
      setAdminConfig: this.stmt(
        'INSERT OR REPLACE INTO admin_config (id, config_json) VALUES (1, ?)',
      ),
      getUserMessageState: this.stmt(
        'SELECT state_json FROM user_message_state WHERE username = ?',
      ),
      setUserMessageState: this.stmt(
        'INSERT OR REPLACE INTO user_message_state (username, state_json) VALUES (?, ?)',
      ),
      // delete by username
      deletePlayRecordsByUser: this.stmt(
        'DELETE FROM play_records WHERE username = ?',
      ),
      deleteFavoritesByUser: this.stmt(
        'DELETE FROM favorites WHERE username = ?',
      ),
      deleteSearchHistoryByUser: this.stmt(
        'DELETE FROM search_history WHERE username = ?',
      ),
      deleteSkipConfigsByUser: this.stmt(
        'DELETE FROM skip_configs WHERE username = ?',
      ),
      deletePlaybackSessionsByUser: this.stmt(
        'DELETE FROM playback_sessions WHERE username = ?',
      ),
      deleteUserMessageStateByUser: this.stmt(
        'DELETE FROM user_message_state WHERE username = ?',
      ),
      recordUserLogin: this.stmt(
        'INSERT OR REPLACE INTO user_login_activity (username, last_login_at) VALUES (?, ?)',
      ),
      getUserLastLogin: this.stmt(
        'SELECT last_login_at FROM user_login_activity WHERE username = ?',
      ),
      deleteLoginActivityByUser: this.stmt(
        'DELETE FROM user_login_activity WHERE username = ?',
      ),
      backfillLoginActivity: this.stmt(
        'INSERT OR IGNORE INTO user_login_activity (username, last_login_at) SELECT username, ? FROM users',
      ),
      getDanmakuEpisodeId: this.stmt(
        'SELECT episode_id FROM user_danmaku_episodes WHERE username = ? AND scope_key = ?',
      ),
      setDanmakuEpisodeId: this.stmt(
        'INSERT OR REPLACE INTO user_danmaku_episodes (username, scope_key, episode_id, updated_at) VALUES (?, ?, ?, ?)',
      ),
      deleteDanmakuEpisodeId: this.stmt(
        'DELETE FROM user_danmaku_episodes WHERE username = ? AND scope_key = ?',
      ),
      getDanmakuEnabledPreference: this.stmt(
        'SELECT enabled FROM user_danmaku_settings WHERE username = ?',
      ),
      setDanmakuEnabledPreference: this.stmt(
        'INSERT OR REPLACE INTO user_danmaku_settings (username, enabled) VALUES (?, ?)',
      ),
      deleteDanmakuEnabledPreferenceByUser: this.stmt(
        'DELETE FROM user_danmaku_settings WHERE username = ?',
      ),
      getSharedCache: this.stmt(
        `SELECT value_text, fresh_until, stale_until, lease_until
         FROM shared_cache WHERE cache_key = ? LIMIT 1`,
      ),
      acquireSharedCacheLease: this.stmt(
        `INSERT INTO shared_cache (
           cache_key, value_text, value_bytes, fresh_until, stale_until,
           lease_token, lease_until, updated_at
         ) VALUES (?, '', 0, 0, 0, ?, ?, ?)
         ON CONFLICT(cache_key) DO UPDATE SET
           lease_token = excluded.lease_token,
           lease_until = excluded.lease_until,
           updated_at = excluded.updated_at
         WHERE shared_cache.lease_until <= excluded.updated_at`,
      ),
      setSharedCache: this.stmt(
        `UPDATE shared_cache
         SET value_text = ?, value_bytes = ?, fresh_until = ?, stale_until = ?,
             lease_token = NULL, lease_until = 0, updated_at = ?
         WHERE cache_key = ? AND lease_token = ?`,
      ),
      releaseSharedCacheLease: this.stmt(
        `UPDATE shared_cache
         SET lease_token = NULL, lease_until = 0
         WHERE cache_key = ? AND lease_token = ?`,
      ),
      getSharedCacheMetadata: this.stmt(
        `SELECT cache_key, updated_at, value_bytes
         FROM shared_cache INDEXED BY idx_shared_cache_budget WHERE lease_until <= ?
         ORDER BY updated_at DESC, cache_key DESC LIMIT ?`,
      ),
      trimSharedCache: this.stmt(
        `DELETE FROM shared_cache WHERE cache_key IN (
           SELECT cache_key FROM shared_cache
           WHERE lease_until <= ? AND (updated_at < ? OR (updated_at = ? AND cache_key <= ?))
           ORDER BY updated_at ASC, cache_key ASC LIMIT ?
         )`,
      ),
      pruneSharedCache: this.stmt(
        `DELETE FROM shared_cache
         WHERE cache_key IN (
           SELECT cache_key FROM shared_cache
           WHERE stale_until <= ? AND lease_until <= ?
           ORDER BY stale_until ASC LIMIT ?
         )`,
      ),
    };
  }

  private async checkpointWal(): Promise<void> {
    try {
      this.d1.pragma('wal_checkpoint(TRUNCATE)');
    } catch (error) {
      console.warn('SQLite WAL checkpoint 失败:', error);
    }
  }

  async getPlayRecord(
    userName: string,
    key: string,
  ): Promise<PlayRecord | null> {
    return this.readPlayRecord(normalizeUsername(userName), key);
  }

  private async readPlayRecord(
    username: string,
    key: string,
  ): Promise<PlayRecord | null> {
    const row = (await this.stmts.getPlayRecord.get(username, key)) as
      | { record_json: string }
      | undefined;
    return parseJsonValue<PlayRecord>(row?.record_json);
  }

  private async readPlayRecordTitlePage(
    username: string,
    offset: number,
    limit: number,
  ) {
    return (await this.d1.all(
      `SELECT record_key, json_extract(record_json, '$.title') AS title,
        json_extract(record_json, '$.year') AS year FROM play_records WHERE username = ?
        ORDER BY CAST(json_extract(record_json, '$.save_time') AS REAL) DESC, record_key DESC LIMIT ? OFFSET ?`,
      username,
      limit,
      offset,
    )) as PlayRecordTitleRow[];
  }

  async getLatestPlayRecordByTitle(
    userName: string,
    title: string,
    year: string,
    options?: PlayRecordTitleLookupOptions,
  ): Promise<Record<string, PlayRecord>> {
    const username = normalizeUsername(userName);
    const key = await findLatestPlayRecordKeyByTitle(
      title,
      year,
      (offset, limit) => this.readPlayRecordTitlePage(username, offset, limit),
      options,
    );
    return key ? this.getPlayRecordsByKeys(username, [key]) : {};
  }

  async deduplicatePlayRecords(
    userName: string,
    keepKey: string,
    preserveKey?: string,
  ): Promise<string[]> {
    const username = normalizeUsername(userName);
    const keepRecord = await this.readPlayRecord(username, keepKey);
    const keys = await findDuplicatePlayRecordKeys(
      keepKey,
      keepRecord,
      preserveKey,
      (offset, limit) => this.readPlayRecordTitlePage(username, offset, limit),
    );
    if (!keepRecord || !keys.length) return [];

    // 两个去重请求不能各自删掉对方要保留的记录。
    return this.d1.transaction(async () => {
      const current = await this.readPlayRecord(username, keepKey);
      if (
        !current ||
        current.title !== keepRecord.title ||
        current.year !== keepRecord.year
      )
        return [];
      const loaded = new Map<string, PlayRecord | null>();
      for (const k of keys) {
        loaded.set(k, await this.readPlayRecord(username, k));
      }
      const { deletedKeys, updatedRecord } = prepareDuplicatePlayRecordMerge(
        keepKey,
        current,
        keys,
        (key) => loaded.get(key) ?? null,
      );
      if (updatedRecord) {
        await this.d1.run(
          'UPDATE play_records SET record_json = ? WHERE username = ? AND record_key = ?',
          JSON.stringify(updatedRecord),
          username,
          keepKey,
        );
      }
      await this.deletePlayRecordKeys(username, deletedKeys);
      return deletedKeys;
    })();
  }

  async getPlayRecordsByKeys(
    userName: string,
    keys: string[],
  ): Promise<Record<string, PlayRecord>> {
    const uniqueKeys = [...new Set(keys)];
    if (!uniqueKeys.length) return {};
    const rows = (await this.d1.all(
      `SELECT record_key, record_json FROM play_records WHERE username = ? AND record_key IN (${uniqueKeys.map(() => '?').join(', ')})`,
      normalizeUsername(userName),
      ...uniqueKeys,
    )) as {
      record_key: string;
      record_json: string;
    }[];
    const result: Record<string, PlayRecord> = {};
    for (const row of rows) {
      const record = parseJsonValue<PlayRecord>(row.record_json);
      if (record) result[row.record_key] = record;
    }
    return result;
  }

  async getPlayRecordSnapshot(
    userName: string,
    key: string,
  ): Promise<string | null> {
    const row = (await this.stmts.getPlayRecord.get(
      normalizeUsername(userName),
      key,
    )) as { record_json: string } | undefined;
    return row?.record_json ?? null;
  }

  async setPlayRecord(
    userName: string,
    key: string,
    record: PlayRecord,
  ): Promise<void> {
    const username = normalizeUsername(userName);
    await this.stmts.setPlayRecord.run(username, key, JSON.stringify(record));
  }

  async setPlayRecordIfUnchanged(
    userName: string,
    key: string,
    record: PlayRecord,
    snapshot: string | null,
  ): Promise<boolean> {
    const username = normalizeUsername(userName);
    if (snapshot === null) {
      const result = await this.d1.run(
        'INSERT INTO play_records (username, record_key, record_json) VALUES (?, ?, ?) ON CONFLICT(username, record_key) DO NOTHING',
        username,
        key,
        JSON.stringify(record),
      );
      return result.changes > 0;
    }
    const result = await this.stmts.setPlayRecordIfUnchanged.run(
      JSON.stringify(record),
      username,
      key,
      snapshot,
    );
    return result.changes > 0;
  }

  async setPlayRecords(
    userName: string,
    records: Record<string, PlayRecord>,
  ): Promise<void> {
    const username = normalizeUsername(userName);
    const entries = Object.entries(records);
    if (entries.length === 0) return;
    const save = this.d1.transaction(
      async (
        targetUser: string,
        targetEntries: Array<[string, PlayRecord]>,
      ) => {
        for (const [key, record] of targetEntries) {
          await this.stmts.setPlayRecord.run(
            targetUser,
            key,
            JSON.stringify(record),
          );
        }
      },
    );
    await save(username, entries);
  }

  async getAllPlayRecords(
    userName: string,
  ): Promise<{ [key: string]: PlayRecord }> {
    const username = normalizeUsername(userName);
    const rows = (await this.stmts.getAllPlayRecords.all(username)) as {
      record_key: string;
      record_json: string;
    }[];

    const result: Record<string, PlayRecord> = {};
    for (const row of rows) {
      const parsed = parseJsonValue<PlayRecord>(row.record_json);
      if (parsed) {
        result[row.record_key] = parsed;
      }
    }
    return result;
  }

  async getMetadataRefreshPage(
    ...args: Parameters<IStorage['getMetadataRefreshPage']>
  ): ReturnType<IStorage['getMetadataRefreshPage']> {
    const query = metadataRefreshPageQuery(...args);
    const rows = (await this.d1.all(query.sql, ...query.params)) as Array<{
      user: string;
      work_key: string;
      snapshot: string;
    }>;
    return buildMetadataRefreshPage(rows, query.limit);
  }

  async getStalePlayRecordPage(
    userName: string,
    now: number,
    ttlMs: number,
    limit: number,
    cursorKey?: string,
  ): Promise<MetadataRecordPage<PlayRecord>> {
    const username = normalizeUsername(userName);
    const pageLimit = Math.max(1, Math.floor(limit));
    const staleBefore = now - ttlMs;
    const rows = (
      cursorKey !== undefined
        ? await this.stmts.getStalePlayRecordPageAfter.all(
            username,
            cursorKey,
            staleBefore,
            now,
            pageLimit + 1,
          )
        : await this.stmts.getStalePlayRecordPage.all(
            username,
            staleBefore,
            now,
            pageLimit + 1,
          )
    ) as Array<{ record_key: string; record_json: string }>;

    return buildMetadataRecordPage<PlayRecord>(rows, pageLimit);
  }

  async getPlayRecordPage(
    userName: string,
    limit: number,
    cursorTime?: number,
    cursorKey?: string,
    filter?: 'updated' | 'shelved',
  ): Promise<PlayRecordPage> {
    const username = normalizeUsername(userName);
    if (filter === 'shelved') {
      const where = buildShelvedPlayRecordWhere(SQLITE_TRACKING_DIALECT);
      const cutoff = Date.now() - SHELVED_PLAY_RECORD_AGE_MS;
      const saveTime = SQLITE_TRACKING_DIALECT.jsonTimestamp('save_time');
      const hasCursor = cursorTime !== undefined && !!cursorKey;
      const rows = (await this.d1.all(
        `SELECT record_key, record_json FROM play_records
        WHERE username = ? AND ${where}${hasCursor ? ` AND (${saveTime} < ? OR (${saveTime} = ? AND record_key < ?))` : ''}
        ORDER BY ${saveTime} DESC, record_key DESC LIMIT ?`,
        ...(hasCursor
          ? [username, cutoff, cursorTime, cursorTime, cursorKey, limit + 1]
          : [username, cutoff, limit + 1]),
      )) as { record_key: string; record_json: string }[];
      const count = (await this.d1.get(
        `SELECT COUNT(*) AS count FROM play_records WHERE username = ? AND ${where}`,
        username,
        cutoff,
      )) as { count: number };
      return buildPlayRecordPage(rows, count.count, limit);
    }
    const pageStatement =
      filter === 'updated'
        ? this.stmts.getUpdatedPlayRecordPage
        : this.stmts.getPlayRecordPage;
    const afterStatement =
      filter === 'updated'
        ? this.stmts.getUpdatedPlayRecordPageAfter
        : this.stmts.getPlayRecordPageAfter;
    const countStatement =
      filter === 'updated'
        ? this.stmts.countUpdatedPlayRecords
        : this.stmts.countPlayRecords;
    const rows = (
      cursorTime !== undefined && cursorKey
        ? await afterStatement.all(
            username,
            cursorTime,
            cursorTime,
            cursorKey,
            limit + 1,
          )
        : await pageStatement.all(username, limit + 1)
    ) as { record_key: string; record_json: string }[];
    const countRow = (await countStatement.get(username)) as {
      count: number;
    };
    return buildPlayRecordPage(rows, countRow.count, limit);
  }

  async getUnreadTrackingPlayRecordPage(
    userName: string,
    limit: number,
    cursorTime?: number,
    cursorKey?: string,
  ): Promise<PlayRecordPage> {
    const username = normalizeUsername(userName);
    if (limit === 1 && cursorTime === undefined) {
      const rows = (await this.d1.all(
        `SELECT record_key, record_json, COUNT(*) OVER () AS total
        FROM play_records WHERE username = ? AND ${SQLITE_UNREAD_TRACKING_WHERE}
        ORDER BY ${SQLITE_TRACKING_CREATED_AT} DESC, record_key DESC LIMIT 2`,
        username,
      )) as Array<{
        record_key: string;
        record_json: string;
        total: number;
      }>;
      return buildTrackingPlayRecordPage(
        rows,
        Number(rows[0]?.total ?? 0),
        limit,
      );
    }
    const rows = (
      cursorTime !== undefined && cursorKey
        ? await this.stmts.getUnreadTrackingPlayRecordPageAfter.all(
            username,
            cursorTime,
            cursorTime,
            cursorKey,
            limit + 1,
          )
        : await this.stmts.getUnreadTrackingPlayRecordPage.all(
            username,
            limit + 1,
          )
    ) as Array<{ record_key: string; record_json: string }>;
    const countRow = (await this.stmts.countUnreadTrackingPlayRecords.get(
      username,
    )) as { count: number };
    return buildTrackingPlayRecordPage(rows, countRow.count, limit);
  }

  async deletePlayRecord(userName: string, key: string): Promise<void> {
    const username = normalizeUsername(userName);
    await this.stmts.deletePlayRecord.run(username, key);
  }

  async deletePlayRecords(userName: string, keys: string[]): Promise<void> {
    await this.deletePlayRecordKeys(normalizeUsername(userName), keys);
  }

  private async deletePlayRecordKeys(
    username: string,
    keys: string[],
  ): Promise<void> {
    if (keys.length === 0) return;
    const uniqueKeys = [...new Set(keys)];
    await this.d1.run(
      `DELETE FROM play_records WHERE username = ? AND record_key IN (${uniqueKeys.map(() => '?').join(', ')})`,
      username,
      ...uniqueKeys,
    );
  }

  async deleteAllPlayRecords(userName: string): Promise<void> {
    const username = normalizeUsername(userName);
    await this.stmts.deletePlayRecordsByUser.run(username);
  }

  async getFavoriteUpdateMessagePage(
    userName: string,
    limit: number,
    before?: import('@/lib/message-cursor.server').MessageCursor | null,
  ) {
    const username = normalizeUsername(userName);
    const sql = favoriteMessageQueries('sqlite', username, limit, before);
    if (limit === 1 && !before) {
      const rows = (await this.d1.all(sql.summary, username)) as {
        favorite_key: string;
        favorite_json: string;
        total: number;
      }[];
      return {
        items: favoriteMessagesFromRows(rows),
        total: Number(rows[0]?.total ?? 0),
      };
    }
    const rows = (await this.d1.all(sql.page, ...sql.params)) as {
      favorite_key: string;
      favorite_json: string;
    }[];
    const count = (await this.d1.get(sql.count, username)) as { count: number };
    return { items: favoriteMessagesFromRows(rows), total: count.count };
  }

  async readFavoriteUpdate(
    userName: string,
    key: string,
    episodes: number,
  ): Promise<void> {
    await this.d1.run(
      favoriteReadStatement('sqlite'),
      episodes,
      episodes,
      normalizeUsername(userName),
      key,
      episodes,
    );
  }

  async getFavorite(userName: string, key: string): Promise<Favorite | null> {
    const username = normalizeUsername(userName);
    const row = (await this.stmts.getFavorite.get(username, key)) as
      | { favorite_json: string }
      | undefined;
    return parseJsonValue<Favorite>(row?.favorite_json);
  }

  async setFavorite(
    userName: string,
    key: string,
    favorite: Favorite,
  ): Promise<void> {
    const username = normalizeUsername(userName);
    await this.stmts.setFavorite.run(
      username,
      key,
      JSON.stringify(favorite),
      ...favoriteProjection(key, JSON.stringify(favorite)),
    );
  }

  async setFavoriteTracking(
    userName: string,
    key: string,
    trackingEnabled: boolean,
  ): Promise<Favorite | null> {
    const row = (await this.d1.get(
      `${favoriteTrackingStatement('sqlite')} RETURNING favorite_json`,
      JSON.stringify(trackingEnabled),
      normalizeUsername(userName),
      key,
    )) as { favorite_json: string } | undefined;
    return parseJsonValue<Favorite>(row?.favorite_json);
  }

  async saveMergedFavorite(
    userName: string,
    key: string,
    favorite: Favorite,
  ): Promise<string> {
    const username = normalizeUsername(userName);
    return this.d1.transaction(async () => {
      const sql = mergeSelection(username, key, favorite);
      const rows = (await this.d1.all(sql.sql, ...sql.params)) as {
        favorite_key: string;
        favorite_json: string;
      }[];
      const merged = mergeFavorite(key, favorite, rows);
      const json = JSON.stringify(merged.favorite);
      await this.stmts.setFavorite.run(
        username,
        merged.key,
        json,
        ...favoriteProjection(merged.key, json),
      );
      for (const remove of merged.removeKeys)
        await this.stmts.deleteFavorite.run(username, remove);
      return merged.key;
    })();
  }

  async batchFavorites(
    userName: string,
    input: FavoriteBatchInput,
  ): Promise<{ affected: number }> {
    const username = normalizeUsername(userName);
    const sql = batchSelection('sqlite', username, input);
    return this.d1.transaction(async () => {
      const rows = (await this.d1.all(sql.sql, ...sql.params)) as LibraryRow[];
      const now = Date.now();
      for (const row of rows) {
        if (input.action === 'remove')
          await this.stmts.deleteFavorite.run(username, row.favorite_key);
        else {
          const json = JSON.stringify(
            applyFavoriteStatus(JSON.parse(row.favorite_json), input, now),
          );
          await this.stmts.setFavorite.run(
            username,
            row.favorite_key,
            json,
            ...favoriteProjection(row.favorite_key, json),
          );
        }
      }
      return { affected: rows.length };
    })();
  }

  async getFavoriteForWork(userName: string, work: FavoriteWorkQuery) {
    const sql = workSelection('sqlite', normalizeUsername(userName), work);
    const row = (await this.d1.get(sql.sql, ...sql.params)) as
      | LibraryRow
      | undefined;
    return row ? libraryItem(row) : null;
  }

  async setFavoriteIfUnchanged(
    userName: string,
    key: string,
    favorite: Favorite,
    snapshot: string,
  ): Promise<boolean> {
    const username = normalizeUsername(userName);
    const result = await this.stmts.setFavoriteIfUnchanged.run(
      JSON.stringify(favorite),
      ...favoriteProjection(key, JSON.stringify(favorite)),
      username,
      key,
      snapshot,
    );
    return result.changes > 0;
  }

  async getAllFavorites(
    userName: string,
  ): Promise<{ [key: string]: Favorite }> {
    const username = normalizeUsername(userName);
    const rows = (await this.stmts.getAllFavorites.all(username)) as {
      favorite_key: string;
      favorite_json: string;
    }[];

    const result: Record<string, Favorite> = {};
    for (const row of rows) {
      const parsed = parseJsonValue<Favorite>(row.favorite_json);
      if (parsed) {
        result[row.favorite_key] = parsed;
      }
    }
    return result;
  }

  async getStaleFavoritePage(
    userName: string,
    now: number,
    ttlMs: number,
    limit: number,
    cursorKey?: string,
  ): Promise<MetadataRecordPage<Favorite>> {
    const username = normalizeUsername(userName);
    const pageLimit = Math.max(1, Math.floor(limit));
    const staleBefore = now - ttlMs;
    const rows = (
      cursorKey !== undefined
        ? await this.stmts.getStaleFavoritePageAfter.all(
            username,
            cursorKey,
            staleBefore,
            now,
            pageLimit + 1,
          )
        : await this.stmts.getStaleFavoritePage.all(
            username,
            staleBefore,
            now,
            pageLimit + 1,
          )
    ) as Array<{ favorite_key: string; favorite_json: string }>;

    return buildMetadataFavoritePage(rows, pageLimit);
  }

  async getFavoriteLibraryPage(userName: string, query: FavoriteLibraryQuery) {
    const username = normalizeUsername(userName);
    const sql = libraryStatements('sqlite', username, query);
    return this.d1.transaction(async () => {
      const counts = (await this.d1.get(
        sql.counts,
        ...sql.countParams,
      )) as LibraryCountsRow;
      const rows = (await this.d1.all(
        sql.page,
        ...sql.pageParams,
      )) as LibraryRow[];
      return buildLibraryPage(username, query, rows, counts);
    })();
  }

  async deleteFavorite(userName: string, key: string): Promise<void> {
    const username = normalizeUsername(userName);
    await this.stmts.deleteFavorite.run(username, key);
  }

  async deleteAllFavorites(userName: string): Promise<void> {
    const username = normalizeUsername(userName);
    await this.stmts.deleteFavoritesByUser.run(username);
  }

  private async runListPlan<T>(plan: ListPlan<T>): Promise<T> {
    return this.d1.transaction(async () => {
      let step = plan.next();
      while (!step.done) {
        const { sql, params } = step.value;
        const query = this.d1.prepare(sql);
        const rows = query.reader
          ? ((await query.all(...params)) as ListRow[])
          : (await query.run(...params), []);
        step = plan.next(rows);
      }
      return step.value;
    })();
  }
  async getAnnualActivity(
    ...args: Parameters<IStorage['getAnnualActivity']>
  ): ReturnType<IStorage['getAnnualActivity']> {
    return this.runListPlan(annualActivityPlan('sqlite', ...args));
  }

  async countCapsules(
    ...args: Parameters<IStorage['countCapsules']>
  ): ReturnType<IStorage['countCapsules']> {
    return this.runListPlan(
      new ViewingHappinessPlans('sqlite').countCapsules(...args),
    );
  }
  async getCompletion(
    ...args: Parameters<IStorage['getCompletion']>
  ): ReturnType<IStorage['getCompletion']> {
    return this.runListPlan(
      new ViewingHappinessPlans('sqlite').getCompletion(...args),
    );
  }
  async createCapsule(
    ...args: Parameters<IStorage['createCapsule']>
  ): ReturnType<IStorage['createCapsule']> {
    return this.runListPlan(
      new ViewingHappinessPlans('sqlite').createCapsule(...args),
    );
  }
  async getCapsules(
    ...args: Parameters<IStorage['getCapsules']>
  ): ReturnType<IStorage['getCapsules']> {
    return this.runListPlan(
      new ViewingHappinessPlans('sqlite').getCapsules(...args),
    );
  }
  async deleteCapsule(
    ...args: Parameters<IStorage['deleteCapsule']>
  ): ReturnType<IStorage['deleteCapsule']> {
    return this.runListPlan(
      new ViewingHappinessPlans('sqlite').deleteCapsule(...args),
    );
  }
  async openCapsule(
    ...args: Parameters<IStorage['openCapsule']>
  ): ReturnType<IStorage['openCapsule']> {
    return this.runListPlan(
      new ViewingHappinessPlans('sqlite').openCapsule(...args),
    );
  }
  async getCapsuleMessages(
    ...args: Parameters<IStorage['getCapsuleMessages']>
  ): ReturnType<IStorage['getCapsuleMessages']> {
    return this.runListPlan(
      new ViewingHappinessPlans('sqlite').getCapsuleMessages(...args),
    );
  }
  async readAllCapsules(
    ...args: Parameters<IStorage['readAllCapsules']>
  ): ReturnType<IStorage['readAllCapsules']> {
    return this.runListPlan(
      new ViewingHappinessPlans('sqlite').readAllCapsules(...args),
    );
  }
  async getTrackingCalendarItems(
    userName: string,
  ): ReturnType<IStorage['getTrackingCalendarItems']> {
    const username = normalizeUsername(userName);
    const rows = (await this.d1.all(
      trackingCalendarSql('sqlite'),
      username,
      username,
    )) as TrackingCalendarRow[];
    return trackingCalendarItems(rows as TrackingCalendarRow[]);
  }

  async countPlazaLists(
    ...args: Parameters<IStorage['countPlazaLists']>
  ): ReturnType<IStorage['countPlazaLists']> {
    return this.runListPlan(new ListPlans('sqlite').countPlazaLists(...args));
  }
  async getListHeaderPreview(
    ...args: Parameters<IStorage['getListHeaderPreview']>
  ): ReturnType<IStorage['getListHeaderPreview']> {
    return this.runListPlan(
      new ListPlans('sqlite').getListHeaderPreview(...args),
    );
  }
  async setListLike(
    ...args: Parameters<IStorage['setListLike']>
  ): ReturnType<IStorage['setListLike']> {
    return this.runListPlan(new ListPlans('sqlite').setListLike(...args));
  }
  async recordListView(
    ...args: Parameters<IStorage['recordListView']>
  ): ReturnType<IStorage['recordListView']> {
    return this.runListPlan(new ListPlans('sqlite').recordListView(...args));
  }
  async getPlazaLists(
    ...args: Parameters<IStorage['getPlazaLists']>
  ): ReturnType<IStorage['getPlazaLists']> {
    return this.runListPlan(new ListPlans('sqlite').getPlazaLists(...args));
  }
  async getLists(
    ...args: Parameters<IStorage['getLists']>
  ): ReturnType<IStorage['getLists']> {
    return this.runListPlan(new ListPlans('sqlite').getLists(...args));
  }
  async getSavedLists(
    ...args: Parameters<IStorage['getSavedLists']>
  ): ReturnType<IStorage['getSavedLists']> {
    return this.runListPlan(new ListPlans('sqlite').getSavedLists(...args));
  }
  async countSavedLists(
    ...args: Parameters<IStorage['countSavedLists']>
  ): ReturnType<IStorage['countSavedLists']> {
    return this.runListPlan(new ListPlans('sqlite').countSavedLists(...args));
  }
  async countUserLists(
    ...args: Parameters<IStorage['countUserLists']>
  ): ReturnType<IStorage['countUserLists']> {
    return this.runListPlan(new ListPlans('sqlite').countUserLists(...args));
  }
  async getList(
    ...args: Parameters<IStorage['getList']>
  ): ReturnType<IStorage['getList']> {
    return this.runListPlan(new ListPlans('sqlite').getList(...args));
  }
  async createList(
    ...args: Parameters<IStorage['createList']>
  ): ReturnType<IStorage['createList']> {
    return this.runListPlan(new ListPlans('sqlite').createList(...args));
  }
  async updateList(
    ...args: Parameters<IStorage['updateList']>
  ): ReturnType<IStorage['updateList']> {
    return this.runListPlan(new ListPlans('sqlite').updateList(...args));
  }
  async deleteList(
    ...args: Parameters<IStorage['deleteList']>
  ): ReturnType<IStorage['deleteList']> {
    return this.runListPlan(new ListPlans('sqlite').deleteList(...args));
  }
  async addListItem(
    ...args: Parameters<IStorage['addListItem']>
  ): ReturnType<IStorage['addListItem']> {
    return this.runListPlan(new ListPlans('sqlite').addListItem(...args));
  }
  async removeListItem(
    ...args: Parameters<IStorage['removeListItem']>
  ): ReturnType<IStorage['removeListItem']> {
    return this.runListPlan(new ListPlans('sqlite').removeListItem(...args));
  }
  async reorderListItems(
    ...args: Parameters<IStorage['reorderListItems']>
  ): ReturnType<IStorage['reorderListItems']> {
    return this.runListPlan(new ListPlans('sqlite').reorderListItems(...args));
  }

  async getMessageSourceSummary(
    ...args: Parameters<IStorage['getMessageSourceSummary']>
  ): ReturnType<IStorage['getMessageSourceSummary']> {
    return readMessageSourceSummary(
      {
        dialect: 'sqlite',
        rows: async <T>(sql: string, params: unknown[] = []) =>
          (await this.d1.all(sql, ...params)) as T[],
        run: async (sql, params = []) =>
          (await this.d1.run(sql, ...params)).changes,
      },
      ...args,
    );
  }

  private get social() {
    return new ReviewSocialStorage({
      dialect: 'sqlite',
      rows: async <T>(sql: string, params: unknown[] = []) =>
        (await this.d1.all(sql, ...params)) as T[],
      run: async (sql, params = []) =>
        (await this.d1.run(sql, ...params)).changes,
    });
  }

  async getUserProfile(
    ...args: Parameters<IStorage['getUserProfile']>
  ): ReturnType<IStorage['getUserProfile']> {
    return this.social.getUserProfile(...args);
  }

  async getUserProfileById(
    ...args: Parameters<IStorage['getUserProfileById']>
  ): ReturnType<IStorage['getUserProfileById']> {
    return this.social.getUserProfileById(...args);
  }

  async ensureUserProfile(
    ...args: Parameters<IStorage['ensureUserProfile']>
  ): ReturnType<IStorage['ensureUserProfile']> {
    return this.social.ensureUserProfile(...args);
  }

  async updateUserProfile(
    ...args: Parameters<IStorage['updateUserProfile']>
  ): ReturnType<IStorage['updateUserProfile']> {
    await this.ensureUserProfile(args[0]);
    try {
      await this.runListPlan(updateUserProfilePlan('sqlite', ...args));
    } catch (error) {
      if (isSqliteUniqueConstraintError(error)) throw new NicknameTakenError();
      throw error;
    }
    return (await this.getUserProfile(args[0]))!;
  }

  async isNicknameAvailable(
    ...args: Parameters<IStorage['isNicknameAvailable']>
  ): ReturnType<IStorage['isNicknameAvailable']> {
    return this.social.isNicknameAvailable(...args);
  }

  async getAnnualRecap(
    ...args: Parameters<IStorage['getAnnualRecap']>
  ): ReturnType<IStorage['getAnnualRecap']> {
    return this.social.getAnnualRecap(...args);
  }
  async getAnnualRecapYears(
    ...args: Parameters<IStorage['getAnnualRecapYears']>
  ): ReturnType<IStorage['getAnnualRecapYears']> {
    return this.social.getAnnualRecapYears(...args);
  }
  async saveAnnualRecap(
    ...args: Parameters<IStorage['saveAnnualRecap']>
  ): ReturnType<IStorage['saveAnnualRecap']> {
    return this.social.saveAnnualRecap(...args);
  }
  async deleteAnnualRecap(
    ...args: Parameters<IStorage['deleteAnnualRecap']>
  ): ReturnType<IStorage['deleteAnnualRecap']> {
    return this.social.deleteAnnualRecap(...args);
  }
  async getFollowRecapMessages(
    ...args: Parameters<IStorage['getFollowRecapMessages']>
  ): ReturnType<IStorage['getFollowRecapMessages']> {
    return this.social.getFollowRecapMessages(...args);
  }
  async getFollowRecapMessageCount(
    ...args: Parameters<IStorage['getFollowRecapMessageCount']>
  ): ReturnType<IStorage['getFollowRecapMessageCount']> {
    return this.social.getFollowRecapMessageCount(...args);
  }
  async getProfileShowcase(username: string) {
    return this.social.getProfileShowcase(username);
  }

  async getUserProfileView(
    ...args: Parameters<IStorage['getUserProfileView']>
  ): ReturnType<IStorage['getUserProfileView']> {
    return this.social.getUserProfileView(...args);
  }

  async setUserFollow(
    ...args: Parameters<IStorage['setUserFollow']>
  ): ReturnType<IStorage['setUserFollow']> {
    return this.social.setUserFollow(...args);
  }

  async getUserFollowPage(
    ...args: Parameters<IStorage['getUserFollowPage']>
  ): ReturnType<IStorage['getUserFollowPage']> {
    return this.social.getUserFollowPage(...args);
  }

  async getUserPublicReviewPage(
    ...args: Parameters<IStorage['getUserPublicReviewPage']>
  ): ReturnType<IStorage['getUserPublicReviewPage']> {
    return this.social.getUserPublicReviewPage(...args);
  }

  async setVideoReviewLike(
    ...args: Parameters<IStorage['setVideoReviewLike']>
  ): ReturnType<IStorage['setVideoReviewLike']> {
    return this.social.setVideoReviewLike(...args);
  }

  async reportVideoReview(
    ...args: Parameters<IStorage['reportVideoReview']>
  ): ReturnType<IStorage['reportVideoReview']> {
    return this.social.reportVideoReview(...args);
  }

  async getReviewReportPage(
    ...args: Parameters<IStorage['getReviewReportPage']>
  ): ReturnType<IStorage['getReviewReportPage']> {
    return this.social.getReviewReportPage(...args);
  }

  async getFollowReviewMessageCount(
    ...args: Parameters<IStorage['getFollowReviewMessageCount']>
  ): Promise<number> {
    return this.social.getFollowReviewMessageCount(...args);
  }

  async getFollowReviewMessages(
    ...args: Parameters<IStorage['getFollowReviewMessages']>
  ): ReturnType<IStorage['getFollowReviewMessages']> {
    return this.social.getFollowReviewMessages(...args);
  }

  private async runNoticeMutation(mutation: NoticeMutation): Promise<number> {
    return this.d1.transaction(async () => {
      let step = mutation.next();
      while (!step.done) {
        const statement = step.value;
        const rows = statement.read
          ? ((await this.d1.all(statement.sql, ...statement.params)) as Record<
              string,
              unknown
            >[])
          : (await this.d1.run(statement.sql, ...statement.params), []);
        step = mutation.next(rows);
      }
      return step.value;
    })();
  }

  private get notices() {
    return new UserNoticeStorage({
      dialect: 'sqlite' as const,
      rows: async <T>(sql: string, params: unknown[] = []) =>
        (await this.d1.all(sql, ...params)) as T[],
      run: async (sql: string, params: unknown[] = []) =>
        (await this.d1.run(sql, ...params)).changes,
    });
  }
  async getUserNoticeMessages(
    ...args: Parameters<IStorage['getUserNoticeMessages']>
  ) {
    return this.notices.messages(...args);
  }
  async getUserNoticeCount(
    ...args: Parameters<IStorage['getUserNoticeCount']>
  ) {
    return this.notices.count(...args);
  }
  async purgeUserNotices(before: number): Promise<number> {
    return (
      await this.d1.run(
        'DELETE FROM user_notice_events WHERE created_at <= ?',
        before,
      )
    ).changes;
  }

  async deleteReviewReply(
    id: string,
    username: string,
    admin = false,
  ): Promise<boolean> {
    return (
      (await this.runNoticeMutation(
        new NoticeModeration('sqlite').reply(id, username, admin),
      )) > 0
    );
  }
  async moderateReplyReports(
    id: string,
    action: 'dismiss' | 'delete-reply',
  ): Promise<void> {
    await this.runNoticeMutation(
      new NoticeModeration('sqlite').reply(id, '', true, action),
    );
  }

  async getReviewReplies(
    ...args: Parameters<IStorage['getReviewReplies']>
  ): ReturnType<IStorage['getReviewReplies']> {
    return this.social.getReviewReplies(...args);
  }

  async postReviewReply(
    ...args: Parameters<IStorage['postReviewReply']>
  ): ReturnType<IStorage['postReviewReply']> {
    return this.social.postReviewReply(...args);
  }

  async reportReviewReply(
    ...args: Parameters<IStorage['reportReviewReply']>
  ): ReturnType<IStorage['reportReviewReply']> {
    return this.social.reportReviewReply(...args);
  }

  async getReviewReplyMessages(
    ...args: Parameters<IStorage['getReviewReplyMessages']>
  ): ReturnType<IStorage['getReviewReplyMessages']> {
    return this.social.getReviewReplyMessages(...args);
  }

  async getReviewReplyMessageCount(
    ...args: Parameters<IStorage['getReviewReplyMessageCount']>
  ): ReturnType<IStorage['getReviewReplyMessageCount']> {
    return this.social.getReviewReplyMessageCount(...args);
  }

  async getPublicReview(
    ...args: Parameters<IStorage['getPublicReview']>
  ): ReturnType<IStorage['getPublicReview']> {
    return this.social.getPublicReview(...args);
  }

  async getSocialNotifications(
    ...args: Parameters<IStorage['getSocialNotifications']>
  ): ReturnType<IStorage['getSocialNotifications']> {
    return this.social.getSocialNotifications(...args);
  }

  async getSocialNotificationCount(
    ...args: Parameters<IStorage['getSocialNotificationCount']>
  ): ReturnType<IStorage['getSocialNotificationCount']> {
    return this.social.getSocialNotificationCount(...args);
  }

  async getUserSocialData(
    ...args: Parameters<IStorage['getUserSocialData']>
  ): ReturnType<IStorage['getUserSocialData']> {
    return this.social.getUserSocialData(...args);
  }

  async addUserDanmaku(item: StoredUserDanmaku): Promise<void> {
    await this.d1.run(USER_DANMAKU_INSERT, ...userDanmakuValues(item));
  }
  async getUserDanmaku(
    episodeKey: string,
    limit: number,
  ): Promise<StoredUserDanmaku[]> {
    return (
      (await this.d1.all(
        `SELECT ${USER_DANMAKU_PROJECTION} FROM user_danmaku WHERE episode_key = ? ORDER BY created_at DESC, id DESC LIMIT ?`,
        episodeKey,
        limit,
      )) as StoredUserDanmaku[]
    ).map(storedUserDanmaku);
  }
  async getAllUserDanmaku(username: string): Promise<StoredUserDanmaku[]> {
    return (
      (await this.d1.all(
        `SELECT ${USER_DANMAKU_PROJECTION} FROM user_danmaku WHERE username = ? ORDER BY created_at DESC, id DESC`,
        normalizeUsername(username),
      )) as StoredUserDanmaku[]
    ).map(storedUserDanmaku);
  }
  async deleteUserDanmaku(id: string, username?: string): Promise<boolean> {
    return (
      (
        await this.d1.run(
          `DELETE FROM user_danmaku WHERE id = ?${username === undefined ? '' : ' AND username = ?'}`,
          ...(username === undefined
            ? [id]
            : [id, normalizeUsername(username)]),
        )
      ).changes > 0
    );
  }
  async getUserDanmakuPage(
    query: Parameters<IStorage['getUserDanmakuPage']>[0],
  ): Promise<StoredUserDanmaku[]> {
    const { sql, params } = userDanmakuPageSql(query);
    return ((await this.d1.all(sql, ...params)) as StoredUserDanmaku[]).map(
      storedUserDanmaku,
    );
  }
  async deleteUserDanmakuBatch(ids: string[]): Promise<number> {
    return this.runNoticeMutation(new NoticeModeration('sqlite').danmaku(ids));
  }

  async getVideoReview(
    userName: string,
    titleNorm: string,
    year: string,
  ): Promise<VideoReview | null> {
    const username = normalizeUsername(userName);
    const row = (
      year
        ? await this.stmts.getVideoReview.get(
            username,
            titleNorm,
            year,
            year,
            year,
          )
        : await this.stmts.getLatestVideoReview.get(username, titleNorm)
    ) as VideoReviewRow | undefined;
    return row ? (JSON.parse(row.review_json) as VideoReview) : null;
  }

  async setVideoReview(userName: string, review: VideoReview): Promise<void> {
    await this.stmts.setVideoReview.run(
      normalizeUsername(userName),
      review.title_norm,
      review.year,
      JSON.stringify(review),
      review.is_public ? 1 : 0,
      review.updated_at,
      review.is_public ? review.updated_at : null,
    );
  }

  async deleteVideoReview(
    userName: string,
    titleNorm: string,
    year: string,
    publicOnly = false,
  ): Promise<void> {
    await this.runNoticeMutation(
      new NoticeModeration('sqlite').review(
        userName,
        titleNorm,
        year,
        'delete-review',
        publicOnly,
      ),
    );
  }
  async moderateReviewReports(
    author: string,
    title: string,
    year: string,
    action: 'dismiss' | 'mark-spoiler' | 'delete-review',
  ): Promise<void> {
    await this.runNoticeMutation(
      new NoticeModeration('sqlite').review(author, title, year, action, true),
    );
  }

  async getMyVideoReviewPage(
    ...args: Parameters<IStorage['getMyVideoReviewPage']>
  ): ReturnType<IStorage['getMyVideoReviewPage']> {
    return this.social.getMyVideoReviewPage(...args);
  }
  async getMyVideoReviewCount(
    ...args: Parameters<IStorage['getMyVideoReviewCount']>
  ): ReturnType<IStorage['getMyVideoReviewCount']> {
    return this.social.getMyVideoReviewCount(...args);
  }
  async getMyVideoReviewRatings(
    ...args: Parameters<IStorage['getMyVideoReviewRatings']>
  ): ReturnType<IStorage['getMyVideoReviewRatings']> {
    return this.social.getMyVideoReviewRatings(...args);
  }
  async getWorkWatchStatuses(
    ...args: Parameters<IStorage['getWorkWatchStatuses']>
  ): ReturnType<IStorage['getWorkWatchStatuses']> {
    return this.social.getWorkWatchStatuses(...args);
  }

  async getFollowOpinions(
    ...args: Parameters<IStorage['getFollowOpinions']>
  ): ReturnType<IStorage['getFollowOpinions']> {
    return this.social.getFollowOpinions(...args);
  }

  async getTasteMatch(
    ...args: Parameters<IStorage['getTasteMatch']>
  ): ReturnType<IStorage['getTasteMatch']> {
    return this.social.getTasteMatch(...args);
  }

  async getWorkVideoReviewPage(
    ...args: Parameters<IStorage['getWorkVideoReviewPage']>
  ): ReturnType<IStorage['getWorkVideoReviewPage']> {
    return this.social.getWorkVideoReviewPage(...args);
  }

  async getAllVideoReviews(userName: string): Promise<VideoReview[]> {
    const rows = (await this.stmts.getAllVideoReviews.all(
      normalizeUsername(userName),
    )) as VideoReviewRow[];
    return rows.map((row) => JSON.parse(row.review_json) as VideoReview);
  }

  async getPublicVideoReviewsForWork(
    titleNorm: string,
    year: string,
    viewer = '',
  ): Promise<WorkReviewSummary> {
    const result = await this.d1.transaction(async () => {
      const summary = (await this.stmts.getVideoReviewSummary.get(
        titleNorm,
        year,
        year,
      )) as { average: number | null; count: number };
      const rows = (await this.stmts.getPublicVideoReviewsForWork.all(
        titleNorm,
        year,
        year,
      )) as VideoReviewRow[];
      return {
        average: summary.average,
        count: summary.count,
        rows,
        distribution: (await this.d1.all(
          REVIEW_SQL.distribution,
          titleNorm,
          year,
          year,
        )) as { bucket: number; count: number }[],
      };
    })();
    const distribution = Array<number>(10).fill(0);
    for (const row of result.distribution)
      distribution[Math.min(9, Math.max(0, Number(row.bucket) - 1))] += Number(
        row.count,
      );
    return {
      average: result.average,
      count: result.count,
      distribution,
      reviews: (await this.social.enrichReviews(result.rows, viewer)).map(
        publicReview,
      ),
    };
  }

  async getPublicVideoReviewPage(
    cursor?: string,
    q?: string,
  ): Promise<AdminVideoReviewPage> {
    const rows = (await this.stmts.getPublicVideoReviewPage.all(
      ...reviewPageParams(cursor, q),
    )) as VideoReviewRow[];
    return reviewPage(await this.social.enrichReviews(rows));
  }

  async getOAuthIdentity(id: string) {
    return readOAuthIdentity(
      (await this.d1.get(
        "SELECT * FROM oauth_identities WHERE provider = 'linuxdo' AND provider_user_id = ?",
        id,
      )) as Record<string, unknown> | undefined,
    );
  }
  async getUserOAuthIdentity(username: string) {
    return readOAuthIdentity(
      (await this.d1.get(
        "SELECT * FROM oauth_identities WHERE provider = 'linuxdo' AND username = ?",
        normalizeUsername(username),
      )) as Record<string, unknown> | undefined,
    );
  }
  async bindOAuthIdentity(identity: OAuthIdentity): Promise<OAuthBindResult> {
    const username = normalizeUsername(identity.username);
    return this.d1.transaction(async () => {
      if (!(await this.stmts.checkUserExist.get(username)))
        return 'user_missing';
      const existing = readOAuthIdentity(
        (await this.d1.get(
          "SELECT * FROM oauth_identities WHERE provider = 'linuxdo' AND provider_user_id = ?",
          identity.providerUserId,
        )) as Record<string, unknown> | undefined,
      );
      if (existing)
        return existing.username === username ? 'bound' : 'identity_taken';
      if (
        await this.d1.get(
          "SELECT 1 FROM oauth_identities WHERE provider = 'linuxdo' AND username = ?",
          username,
        )
      )
        return 'user_bound';
      await this.d1.run(
        OAUTH_INSERT,
        ...oauthIdentityParams({ ...identity, username, autoCreated: false }),
      );
      return 'bound';
    })();
  }
  async unbindOAuthIdentity(username: string): Promise<boolean> {
    return (
      (
        await this.d1.run(
          "DELETE FROM oauth_identities WHERE provider = 'linuxdo' AND username = ? AND auto_created = 0",
          normalizeUsername(username),
        )
      ).changes > 0
    );
  }
  async updateOAuthProviderUsername(id: string, name: string): Promise<void> {
    await this.d1.run(
      "UPDATE oauth_identities SET provider_username = ? WHERE provider = 'linuxdo' AND provider_user_id = ?",
      name,
      id,
    );
  }

  async registerUser(
    userName: string,
    password: string,
    nickname?: string,
    userGroups?: string[],
    identity?: import('@/lib/oauth-identity').OAuthIdentity,
    inviteCode?: string,
  ): Promise<void> {
    const username = assertValidUsernameFormat(userName);
    if (await this.stmts.checkUserExist.get(username)) {
      throw new Error('用户已存在');
    }
    const hashed = await hashPassword(password);
    try {
      await this.registerUserWithActivity(
        username,
        hashed,
        Date.now(),
        nickname,
        userGroups,
        identity,
        inviteCode,
      );
    } catch (error) {
      if (isSqliteUniqueConstraintError(error)) {
        throw new Error('用户已存在');
      }
      throw error;
    }
  }

  // 建号与活跃记录同事务写入
  private async registerUserWithActivity(
    username: string,
    hashedPassword: string,
    now: number,
    nickname?: string,
    userGroups?: string[],
    identity?: OAuthIdentity,
    inviteCode?: string,
  ): Promise<void> {
    await this.d1.transaction(async () => {
      // 第三方自动建号写入的是随机密码，记为未设密，允许用户免旧密码首次设置
      await this.stmts.registerUser.run(
        username,
        hashedPassword,
        identity ? 0 : 1,
      );
      if (identity)
        await this.d1.run(
          OAUTH_INSERT,
          ...oauthIdentityParams({
            ...identity,
            username,
            autoCreated: true,
          }),
        );
      await this.stmts.recordUserLogin.run(username, now);
      if (inviteCode)
        await this.d1.run(
          'INSERT INTO invite_code_redemptions (username, code, redeemed_at) VALUES (?, ?, ?)',
          username,
          inviteCode,
          now,
        );
      await this.insertUserProfile(username, nickname);
      await new D1UserAccess(this.d1).put({
        username,
        role: 'user',
        tags: userGroups,
      });
    })();
  }

  async verifyUser(userName: string, password: string): Promise<boolean> {
    const username = normalizeUsername(userName);
    const row = (await this.stmts.getPassword.get(username)) as
      | { password: string }
      | undefined;
    if (!row) return false;

    const { match, needsRehash } = await verifyPassword(password, row.password);
    if (match && needsRehash) {
      const hashed = await hashPassword(password);
      await this.stmts.updatePassword.run(hashed, username);
    }
    return match;
  }

  async checkUserExist(userName: string): Promise<boolean> {
    const username = normalizeUsername(userName);
    return Boolean(await this.stmts.checkUserExist.get(username));
  }

  async isPasswordSet(userName: string): Promise<boolean> {
    const row = (await this.d1.get(
      'SELECT password_set FROM users WHERE username = ?',
      normalizeUsername(userName),
    )) as { password_set: number } | undefined;
    return Boolean(row?.password_set);
  }

  async changePassword(
    userName: string,
    newPassword: string,
    admin = false,
    currentPassword?: string | null,
  ): Promise<boolean> {
    const username = normalizeUsername(userName);
    const hashed = await hashPassword(newPassword);
    const old = (await this.d1.get(
      'SELECT password, password_set FROM users WHERE username = ?',
      username,
    )) as { password: string; password_set: number } | undefined;
    if (!old) return false;
    if (currentPassword !== undefined) {
      if (
        old.password_set &&
        (!currentPassword ||
          !(await verifyPassword(currentPassword, old.password)).match)
      )
        return false;
    }
    if (admin && (await verifyPassword(newPassword, old.password)).match)
      return true;
    await this.d1.transaction(async () => {
      const result = await this.d1.run(
        'UPDATE users SET password = ?, password_set = 1 WHERE username = ? AND password = ?',
        hashed,
        username,
        old.password,
      );
      if (!result.changes) throw new Error('密码已变化，请重试');
      if (admin) {
        const event = noticeInsert(
          'sqlite',
          username,
          `password:${old.password}`,
          'account-change',
          'password-changed',
          {},
        );
        await this.d1.run(event.sql, ...event.params);
      }
    })();
    return true;
  }

  async deleteUser(
    userName: string,
    permissions?: Parameters<IStorage['deleteUser']>[1],
  ): Promise<void> {
    if (!(await this.deleteManagedUser(userName, undefined, permissions)))
      throw new Error('用户权限已变化，请刷新后重试');
  }

  async getUserAccess(username: string) {
    return new D1UserAccess(this.d1).get(username);
  }

  async updateUserAccess(...args: Parameters<IStorage['updateUserAccess']>) {
    return new D1UserAccess(this.d1).update(...args);
  }

  async removeUserGroup(group: string) {
    await new D1UserAccess(this.d1).removeGroup(group);
  }

  async removeUserSource(source: string) {
    await new D1UserAccess(this.d1).removeSource(source);
  }

  async deleteUserIfInactive(
    userName: string,
    before: number,
    operatorUsername: string,
  ): Promise<boolean> {
    return this.deleteManagedUser(userName, { before, operatorUsername });
  }

  private async deleteManagedUser(
    userName: string,
    guard?: { before: number; operatorUsername: string },
    permissions?: Parameters<IStorage['deleteUser']>[1],
  ): Promise<boolean> {
    const username = normalizeUsername(userName);
    const remove = this.d1.transaction(async (targetUser: string) => {
      if (permissions) {
        const access = await new D1UserAccess(this.d1).get(targetUser);
        if (
          !access ||
          !canManageUserAccess(access, { ...permissions, excludeSelf: true })
        )
          return false;
      }
      if (guard) {
        const access = await new D1UserAccess(this.d1).get(targetUser);
        const activity = (await this.stmts.getUserLastLogin.get(targetUser)) as
          | { last_login_at: number }
          | undefined;
        if (
          access?.role !== 'user' ||
          targetUser === normalizeUsername(guard.operatorUsername) ||
          !activity?.last_login_at ||
          activity.last_login_at > guard.before ||
          !(await this.stmts.checkUserExist.get(targetUser))
        )
          return false;
      }
      await this.runListPlan(
        new ListPlans('sqlite').deleteUserLikes(targetUser),
      );
      await this.d1.run(
        'DELETE FROM user_list_items WHERE list_id IN (SELECT id FROM user_lists WHERE username = ?)',
        targetUser,
      );
      await this.d1.run(
        'DELETE FROM user_lists WHERE username = ?',
        targetUser,
      );
      await this.d1.run(
        'DELETE FROM user_profile_showcase WHERE username = ?',
        targetUser,
      );
      await this.d1.run(
        'DELETE FROM user_profiles WHERE username = ?',
        targetUser,
      );
      await this.d1.run(
        'DELETE FROM user_follows WHERE follower = ? OR followee = ?',
        targetUser,
        targetUser,
      );
      await this.d1.run(
        'DELETE FROM video_review_likes WHERE author = ? OR liker = ?',
        targetUser,
        targetUser,
      );
      await this.d1.run(
        'DELETE FROM video_review_reports WHERE author = ? OR reporter = ?',
        targetUser,
        targetUser,
      );
      await this.d1.run(
        'DELETE FROM user_group_members WHERE username = ?',
        targetUser,
      );
      await this.d1.run(
        'DELETE FROM user_access WHERE username = ?',
        targetUser,
      );
      await this.d1.run(
        'DELETE FROM video_review_reply_reports WHERE reporter = ? OR reply_id IN (SELECT id FROM video_review_replies WHERE author = ? OR username = ?)',
        targetUser,
        targetUser,
        targetUser,
      );
      await this.d1.run(
        'DELETE FROM video_review_replies WHERE author = ? OR username = ?',
        targetUser,
        targetUser,
      );
      await this.d1.run(
        'UPDATE video_review_replies SET reply_to = NULL WHERE reply_to = ?',
        targetUser,
      );
      await this.d1.run(
        'DELETE FROM oauth_identities WHERE username = ?',
        targetUser,
      );
      await this.stmts.deleteUserRow.run(targetUser);
      await this.stmts.deletePlayRecordsByUser.run(targetUser);
      await this.stmts.deleteFavoritesByUser.run(targetUser);
      await this.stmts.deleteVideoReviewsByUser.run(targetUser);
      await this.d1.run(
        'DELETE FROM user_danmaku WHERE username = ?',
        targetUser,
      );
      await this.stmts.deleteSearchHistoryByUser.run(targetUser);
      await this.stmts.deleteSkipConfigsByUser.run(targetUser);
      await this.d1.run(
        'DELETE FROM playback_watch_buckets WHERE username = ?',
        targetUser,
      );
      await this.d1.run(
        'DELETE FROM watch_history WHERE username = ?',
        targetUser,
      );
      await this.stmts.deletePlaybackSessionsByUser.run(targetUser);
      await this.d1.run(
        'DELETE FROM user_watch_totals WHERE username = ?',
        targetUser,
      );
      await this.d1.run(
        'DELETE FROM user_level_events WHERE username = ?',
        targetUser,
      );
      await this.d1.run(
        'DELETE FROM user_notice_events WHERE recipient_username = ?',
        targetUser,
      );
      await this.d1.run(
        'DELETE FROM time_capsules WHERE username = ?',
        targetUser,
      );
      await this.d1.run(
        'DELETE FROM work_completions WHERE username = ?',
        targetUser,
      );
      await this.stmts.deleteUserMessageStateByUser.run(targetUser);
      await this.d1.run(
        'DELETE FROM user_annual_recaps WHERE username = ?',
        targetUser,
      );
      await this.stmts.deleteLoginActivityByUser.run(targetUser);
      await this.d1.run(
        'DELETE FROM invite_code_redemptions WHERE username = ?',
        targetUser,
      );
      await this.d1.run(
        'DELETE FROM user_danmaku_episodes WHERE username = ?',
        targetUser,
      );
      await this.stmts.deleteDanmakuEnabledPreferenceByUser.run(targetUser);
      return true;
    });
    return remove(username);
  }

  async recordUserLogin(userName: string, loginAt: number): Promise<void> {
    const username = normalizeUsername(userName);
    await this.stmts.recordUserLogin.run(username, loginAt);
  }

  async getUserLastLogin(userName: string): Promise<number | null> {
    const username = normalizeUsername(userName);
    const row = (await this.stmts.getUserLastLogin.get(username)) as
      | { last_login_at: number }
      | undefined;
    return row ? Number(row.last_login_at) : null;
  }

  async listAnnouncements(limit: number): Promise<SiteAnnouncement[]> {
    const rows = (await this.d1.all(
      ANNOUNCEMENT_LIST_SQL,
      limit,
    )) as AnnouncementRow[];
    return rows.map(readAnnouncement);
  }

  async countAnnouncements(): Promise<number> {
    const row = (await this.d1.get(
      'SELECT COUNT(*) AS total FROM announcements',
    )) as { total: number };
    return row.total;
  }

  async getPublishedAnnouncements(
    options: Parameters<IStorage['getPublishedAnnouncements']>[0],
  ): Promise<SiteAnnouncement[]> {
    const { sql, params } = publishedAnnouncementQuery(options);
    const rows = (await this.d1.all(sql, ...params)) as AnnouncementRow[];
    return rows.map(readAnnouncement);
  }

  async getAnnouncement(id: string): Promise<SiteAnnouncement | null> {
    const row = (await this.d1.get(
      'SELECT * FROM announcements WHERE id = ?',
      id,
    )) as AnnouncementRow | undefined;
    return row ? readAnnouncement(row) : null;
  }

  async createAnnouncement(announcement: SiteAnnouncement): Promise<void> {
    await this.d1.run(
      ANNOUNCEMENT_INSERT_SQL,
      announcement.id,
      announcement.content,
      announcement.createdAt,
      announcement.updatedAt,
      announcement.publishedAt,
    );
  }

  async updateAnnouncement(
    id: string,
    patch: Parameters<IStorage['updateAnnouncement']>[1],
  ): Promise<SiteAnnouncement | null> {
    const { sql, params } = announcementUpdateQuery(id, patch);
    const row = (await this.d1.get(`${sql} RETURNING *`, ...params)) as
      | AnnouncementRow
      | undefined;
    return row ? readAnnouncement(row) : null;
  }

  async deleteAnnouncement(id: string): Promise<boolean> {
    return (
      (await this.d1.run('DELETE FROM announcements WHERE id = ?', id))
        .changes > 0
    );
  }

  private get invites() {
    return new D1InviteCodeStore(this.d1);
  }

  async getAllInviteCodes() {
    return this.invites.all();
  }
  async queryInviteCodes(query: InviteCodeQuery) {
    return this.invites.page(query);
  }
  async countInviteCodes() {
    return this.invites.count();
  }
  async countActiveInviteCodes() {
    return this.invites.countActive();
  }
  async createInviteCodes(items: InviteCode[]) {
    return this.invites.create(items);
  }
  async createInviteCode(item: InviteCode) {
    const result = await this.createInviteCodes([item]);
    return typeof result === 'string' ? result : ('created' as const);
  }
  async deleteInviteCode(code: string) {
    return this.invites.delete(code);
  }
  async purgeInviteCodes(options: InviteCodePurge) {
    return this.invites.purge(options);
  }
  async reserveInviteCodeUse(code: string): Promise<boolean> {
    return this.invites.reserve(code);
  }
  async releaseInviteCodeUse(code: string): Promise<void> {
    this.invites.release(code);
  }

  async getSearchHistory(userName: string): Promise<string[]> {
    const username = normalizeUsername(userName);
    const rows = (await this.stmts.getSearchHistory.all(username)) as {
      keyword: string;
    }[];
    return rows.map((row) => row.keyword);
  }

  async addSearchHistory(
    userName: string,
    keyword: string,
    limit = SEARCH_HISTORY_LIMIT,
  ): Promise<void> {
    const username = normalizeUsername(userName);
    const historyLimit = Math.min(Math.max(Math.floor(limit), 1), 200);
    const save = this.d1.transaction(async (targetUser: string, kw: string) => {
      await this.stmts.deleteSearchHistoryKeyword.run(targetUser, kw);
      await this.stmts.updateSearchHistoryIndex.run(targetUser);
      await this.stmts.insertSearchHistory.run(targetUser, kw, 0);
      await this.stmts.deleteSearchHistoryOverflow.run(
        targetUser,
        historyLimit,
      );
    });
    await save(username, keyword);
  }

  async deleteSearchHistory(userName: string, keyword?: string): Promise<void> {
    const username = normalizeUsername(userName);
    if (!keyword) {
      await this.stmts.deleteSearchHistoryAll.run(username);
      return;
    }
    await this.stmts.deleteSearchHistoryOne.run(username, keyword);
  }

  async getAdminUserPage(query: AdminUserStorageQuery) {
    const sql = adminUserStatements('sqlite', query);
    return this.d1.transaction(async () => {
      const { total } = (await this.d1.get(sql.count, ...sql.countParams)) as {
        total: number;
      };
      const rows = (await this.d1.all(
        sql.rows,
        ...sql.params,
      )) as AdminUserRow[];
      return adminUserPage(rows, Number(total), sql.scope, sql.limit);
    })();
  }

  async getConfigSubscription(): Promise<ConfigSubscription> {
    return new D1ConfigStateStore(this.d1).subscription();
  }
  async getLiveSourceChannelCounts(): Promise<Record<string, number>> {
    return new D1ConfigStateStore(this.d1).counts();
  }
  async setLiveSourceChannelCount(
    source: NonNullable<AdminConfig['LiveConfig']>[number],
    count: number,
  ): Promise<void> {
    await this.d1.transaction(async () => {
      const row = (await this.stmts.getAdminConfig.get()) as
        | { config_json: string }
        | undefined;
      const config = row ? (JSON.parse(row.config_json) as AdminConfig) : null;
      const live = config?.LiveConfig?.find((item) => item.key === source.key);
      if (
        live &&
        live.url === source.url &&
        live.ua === source.ua &&
        live.epg === source.epg
      )
        await new D1ConfigStateStore(this.d1).setCount(source.key, count);
    })();
  }

  async compareAndSetAdminConfig(
    expected: AdminConfig | null,
    config: AdminConfig,
    state?: ConfigStateUpdate,
  ): Promise<boolean> {
    return this.d1.transaction(async () => {
      const row = (await this.stmts.getAdminConfig.get()) as
        | { config_json: string }
        | undefined;
      const current = row ? JSON.parse(row.config_json) : null;
      if (JSON.stringify(current) !== JSON.stringify(expected)) return false;
      const stateStore = new D1ConfigStateStore(this.d1);
      if (
        state?.subscription &&
        !sameSubscription(
          await stateStore.subscription(),
          state.subscription.expected,
        )
      )
        return false;
      const noticeAccess = new D1UserAccess(this.d1);
      const noticeUsers = configPermissionsChanged(current, config)
        ? await noticeAccess.list()
        : [];
      const removed = removedAccessReferences(current, config);
      const access = new D1UserAccess(this.d1);
      for (const group of removed.groups) await access.removeGroup(group);
      await access.removeSources(removed.sources);
      const now = Date.now();
      const pendingQuery = pendingPermissionNoticesQuery(now);
      const pending = noticeUsers.length
        ? pendingPermissionNotices(
            (await this.d1.all(
              pendingQuery.sql,
              ...pendingQuery.params,
            )) as Record<string, unknown>[],
          )
        : new Map();
      const statements = new Map<string, ReturnType<D1Runner['prepare']>>();
      for (const { username, payload } of configPermissionChanges(
        noticeUsers,
        current,
        config,
      )) {
        const write = permissionNoticeWrite(
          'sqlite',
          username,
          payload,
          pending.get(username),
          now,
        );
        let statement = statements.get(write.sql);
        if (!statement) {
          statement = this.d1.prepare(write.sql);
          statements.set(write.sql, statement);
        }
        await statement.run(...write.params);
      }
      await stateStore.prune(current, config);
      for (const [key, count] of Object.entries(state?.liveCounts || {})) {
        if (config.LiveConfig?.some((live) => live.key === key))
          await stateStore.setCount(key, count);
      }
      if (state?.subscription)
        await stateStore.saveSubscription(state.subscription.next);
      if (JSON.stringify(current) !== JSON.stringify(config))
        await this.stmts.setAdminConfig.run(JSON.stringify(config));
      return true;
    })();
  }

  async getAllUsers(): Promise<string[]> {
    const rows = (await this.stmts.getAllUsers.all()) as { username: string }[];
    return [...new Set(rows.map((row) => normalizeUsername(row.username)))];
  }

  async getUserMessageState(userName: string): Promise<UserMessageState> {
    const username = normalizeUsername(userName);
    const row = (await this.stmts.getUserMessageState.get(username)) as
      | { state_json: string }
      | undefined;
    return parseJsonValue<UserMessageState>(row?.state_json) || {};
  }

  async updateUserMessageState(
    userName: string,
    update: UserMessageStateUpdate,
  ): Promise<UserMessageState> {
    const username = normalizeUsername(userName);
    return this.d1.transaction(async () => {
      const row = (await this.stmts.getUserMessageState.get(username)) as
        | { state_json: string }
        | undefined;
      const next = mergeUserMessageState(
        parseJsonValue<UserMessageState>(row?.state_json) || {},
        update,
      );
      await this.stmts.setUserMessageState.run(username, JSON.stringify(next));
      return next;
    })();
  }

  async setUserMessageState(
    userName: string,
    state: UserMessageState,
  ): Promise<void> {
    const username = normalizeUsername(userName);
    await this.stmts.setUserMessageState.run(username, JSON.stringify(state));
  }

  async getAdminConfig(): Promise<AdminConfig | null> {
    const row = (await this.stmts.getAdminConfig.get()) as
      | { config_json: string }
      | undefined;
    if (!row) {
      return null;
    }
    const parsed = parseJsonValue<AdminConfig>(row.config_json);
    if (!parsed) {
      throw new Error('管理员配置解析失败');
    }
    return parsed;
  }

  async setAdminConfig(config: AdminConfig): Promise<void> {
    await this.stmts.setAdminConfig.run(JSON.stringify(config));
  }

  async getSkipConfig(
    userName: string,
    source: string,
    id: string,
  ): Promise<SkipConfig | null> {
    const username = normalizeUsername(userName);
    const key = `${source}+${id}`;
    const row = (await this.stmts.getSkipConfig.get(username, key)) as
      | { config_json: string }
      | undefined;
    return parseJsonValue<SkipConfig>(row?.config_json);
  }

  async setSkipConfig(
    userName: string,
    source: string,
    id: string,
    config: SkipConfig,
  ): Promise<void> {
    const username = normalizeUsername(userName);
    const key = `${source}+${id}`;
    await this.stmts.setSkipConfig.run(username, key, JSON.stringify(config));
  }

  async deleteSkipConfig(
    userName: string,
    source: string,
    id: string,
  ): Promise<void> {
    const username = normalizeUsername(userName);
    const key = `${source}+${id}`;
    await this.stmts.deleteSkipConfig.run(username, key);
  }

  async getAllSkipConfigs(
    userName: string,
  ): Promise<{ [key: string]: SkipConfig }> {
    const username = normalizeUsername(userName);
    const rows = (await this.stmts.getAllSkipConfigs.all(username)) as {
      config_key: string;
      config_json: string;
    }[];

    const result: Record<string, SkipConfig> = {};
    for (const row of rows) {
      const parsed = parseJsonValue<SkipConfig>(row.config_json);
      if (parsed) {
        result[row.config_key] = parsed;
      }
    }
    return result;
  }

  async getDanmakuEpisodeId(
    userName: string,
    scopeKey: string,
  ): Promise<number | null> {
    const username = normalizeUsername(userName);
    const row = (await this.stmts.getDanmakuEpisodeId.get(
      username,
      scopeKey,
    )) as { episode_id: number } | undefined;
    return row ? row.episode_id : null;
  }

  async setDanmakuEpisodeId(
    userName: string,
    scopeKey: string,
    episodeId: number,
  ): Promise<void> {
    const username = normalizeUsername(userName);
    await this.stmts.setDanmakuEpisodeId.run(
      username,
      scopeKey,
      episodeId,
      Date.now(),
    );
  }

  async deleteDanmakuEpisodeId(
    userName: string,
    scopeKey: string,
  ): Promise<void> {
    const username = normalizeUsername(userName);
    await this.stmts.deleteDanmakuEpisodeId.run(username, scopeKey);
  }

  async getDanmakuEnabledPreference(userName: string): Promise<boolean | null> {
    const username = normalizeUsername(userName);
    const row = (await this.stmts.getDanmakuEnabledPreference.get(username)) as
      | { enabled: number }
      | undefined;
    return row ? row.enabled !== 0 : null;
  }

  async setDanmakuEnabledPreference(
    userName: string,
    enabled: boolean,
  ): Promise<void> {
    const username = normalizeUsername(userName);
    await this.stmts.setDanmakuEnabledPreference.run(username, enabled ? 1 : 0);
  }

  async getSharedCache(key: string): Promise<SharedCacheRecord | null> {
    const row = (await this.stmts.getSharedCache.get(key)) as
      | {
          value_text: string;
          fresh_until: number;
          stale_until: number;
          lease_until: number;
        }
      | undefined;
    if (!row) return null;
    return {
      value: row.value_text,
      freshUntil: row.fresh_until,
      staleUntil: row.stale_until,
      leaseUntil: row.lease_until,
    };
  }

  async acquireSharedCacheLease(
    key: string,
    token: string,
    now: number,
    leaseUntil: number,
  ): Promise<boolean> {
    return (
      (
        await this.stmts.acquireSharedCacheLease.run(
          key,
          token,
          leaseUntil,
          now,
        )
      ).changes > 0
    );
  }

  async setSharedCache(
    key: string,
    token: string,
    value: string,
    freshUntil: number,
    staleUntil: number,
    now: number,
  ): Promise<boolean> {
    return (
      (
        await this.stmts.setSharedCache.run(
          value,
          Buffer.byteLength(value),
          freshUntil,
          staleUntil,
          now,
          key,
          token,
        )
      ).changes > 0
    );
  }

  async releaseSharedCacheLease(key: string, token: string): Promise<void> {
    await this.d1.run(
      `DELETE FROM shared_cache
         WHERE cache_key = ? AND lease_token = ?
           AND LENGTH(value_text) = 0 AND fresh_until = 0 AND stale_until = 0`,
      key,
      token,
    );
    await this.stmts.releaseSharedCacheLease.run(key, token);
  }

  async pruneSharedCache(now: number, limit: number): Promise<void> {
    await pruneSharedCacheBatches(
      limit,
      async (batchSize) =>
        (await this.stmts.pruneSharedCache.run(now, now, batchSize)).changes,
      async () =>
        (await this.stmts.getSharedCacheMetadata.all(
          now,
          SHARED_CACHE_MAX_ENTRIES + 1,
        )) as SharedCacheMetadata[],
      async (boundary, batchSize) =>
        (
          await this.stmts.trimSharedCache.run(
            now,
            boundary.updated_at,
            boundary.updated_at,
            boundary.cache_key,
            batchSize,
          )
        ).changes,
      async (keys) => {
        await this.d1.run(
          `UPDATE shared_cache SET value_bytes = length(CAST(value_text AS BLOB))
          WHERE cache_key IN (${keys.map(() => '?').join(',')}) AND value_bytes IS NULL`,
          ...keys,
        );
      },
    );
  }

  async renewSharedCacheLease(
    key: string,
    token: string,
    now: number,
    leaseUntil: number,
  ): Promise<boolean> {
    return (
      (
        await this.d1.run(
          'UPDATE shared_cache SET lease_until = ? WHERE cache_key = ? AND lease_token = ? AND lease_until > ?',
          leaseUntil,
          key,
          token,
          now,
        )
      ).changes > 0
    );
  }

  async setPlaybackSession(
    userName: string,
    session: PlaybackSession,
  ): Promise<WatchLevelUp> {
    const username = normalizeUsername(userName);
    return this.d1.transaction(async () => {
      const existing = (await this.d1.get(
        'SELECT username, watch_seconds, measurement_version FROM playback_sessions WHERE id = ?',
        session.id,
      )) as
        | {
            username: string;
            watch_seconds: number;
            measurement_version: number;
          }
        | undefined;
      if (
        existing &&
        (existing.username !== username || existing.measurement_version !== 1)
      )
        return null;
      await this.stmts.setPlaybackSession.run(
        session.id,
        username,
        session.source,
        session.video_id,
        session.episode_index,
        session.title,
        session.source_name,
        session.cover,
        session.year,
        session.started_at,
        session.ended_at,
        session.watch_seconds,
        session.last_position,
        session.total_time,
        session.created_at,
        session.updated_at,
      );
      return this.addWatchLevel(
        username,
        Math.max(0, session.watch_seconds - (existing?.watch_seconds ?? 0)) *
          1000,
        session,
        session.ended_at,
      );
    })();
  }

  async saveWatchSessionReport(
    userName: string,
    session: PlaybackSession,
    buckets: PlaybackWatchBucket[],
    history?: WatchHistoryWrite,
  ): Promise<WatchSessionSaveResult> {
    const username = normalizeUsername(userName);
    return this.d1.transaction(async () => {
      const existing = (await this.d1.get(
        'SELECT username, watch_seconds, measurement_version FROM playback_sessions WHERE id = ?',
        session.id,
      )) as
        | {
            username: string;
            watch_seconds: number;
            measurement_version: number;
          }
        | undefined;
      if (
        existing &&
        (existing.username !== username || existing.measurement_version !== 2)
      )
        return { historyId: null, levelUp: null };
      if (
        !buckets.some((bucket) => bucket.watch_ms > 0) &&
        !(await this.d1.get(
          'SELECT 1 FROM playback_watch_buckets WHERE username = ? AND session_id = ? AND watch_ms > 0 LIMIT 1',
          username,
          session.id,
        ))
      )
        return { historyId: null, levelUp: null };
      await this.d1.run(
        `INSERT INTO playback_sessions (
        id, username, source, video_id, episode_index, title, source_name, cover, year,
        started_at, ended_at, watch_seconds, last_position, total_time, created_at, updated_at, measurement_version
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 2)
      ON CONFLICT(id) DO UPDATE SET ended_at = MAX(ended_at, excluded.ended_at),
        last_position = excluded.last_position, total_time = excluded.total_time,
        title = excluded.title, source_name = excluded.source_name, cover = excluded.cover, year = excluded.year,
        updated_at = MAX(updated_at, excluded.updated_at), measurement_version = 2
      WHERE playback_sessions.username = excluded.username`,
        session.id,
        username,
        session.source,
        session.video_id,
        session.episode_index,
        session.title,
        session.source_name,
        session.cover,
        session.year,
        session.started_at,
        session.ended_at,
        session.last_position,
        session.total_time,
        session.created_at,
        session.updated_at,
      );
      const putBucket = this.d1
        .prepare(`INSERT INTO playback_watch_buckets (username, session_id, bucket_start, watch_ms)
        VALUES (?, ?, ?, ?) ON CONFLICT(username, session_id, bucket_start) DO UPDATE SET watch_ms = MAX(watch_ms, excluded.watch_ms)`);
      let delta = 0;
      const bucketTotal = this.d1.prepare(
        'SELECT COALESCE(SUM(watch_ms), 0) AS total FROM playback_watch_buckets WHERE username = ? AND bucket_start = ?',
      );
      for (const bucket of buckets) {
        const before = Number(
          ((await bucketTotal.get(username, bucket.start)) as { total: number })
            .total,
        );
        await putBucket.run(
          username,
          session.id,
          bucket.start,
          bucket.watch_ms,
        );
        const after = Number(
          ((await bucketTotal.get(username, bucket.start)) as { total: number })
            .total,
        );
        delta +=
          Math.min(after, WATCH_LEVEL_BUCKET_CAP_MS) -
          Math.min(before, WATCH_LEVEL_BUCKET_CAP_MS);
      }
      const levelUp = await this.addWatchLevel(
        username,
        delta,
        session,
        session.ended_at,
      );
      const total = (await this.d1.get(
        'SELECT COALESCE(SUM(watch_ms), 0) AS total FROM playback_watch_buckets WHERE username = ? AND session_id = ?',
        username,
        session.id,
      )) as { total: number };
      await this.d1.run(
        'UPDATE playback_sessions SET watch_seconds = ?, measurement_version = 2 WHERE id = ? AND username = ?',
        Math.floor(total.total / 1000),
        session.id,
        username,
      );
      if (!history || total.total <= 0) return { historyId: null, levelUp };
      const values = [
        session.title,
        session.source_name,
        session.cover,
        session.year,
        session.episode_index,
        history.total_episodes,
        history.group_label ?? null,
        history.group_index ?? null,
        history.group_total ?? null,
        session.last_position,
        session.total_time,
        session.updated_at,
      ];
      if (history.id) {
        const result = await this.d1.run(
          `UPDATE watch_history SET title = ?, source_name = ?, cover = ?, year = ?,
          episode_index = ?, total_episodes = ?, group_label = ?, group_index = ?, group_total = ?,
          position = ?, duration = ?, last_watched_at = ? WHERE username = ? AND id = ? AND source = ? AND video_id = ?`,
          ...values,
          username,
          history.id,
          session.source,
          session.video_id,
        );
        return { historyId: result.changes ? history.id : null, levelUp };
      }
      await this.d1.run(
        `INSERT INTO watch_history (
        title, source_name, cover, year, episode_index, total_episodes, group_label, group_index, group_total,
        position, duration, last_watched_at, username, id, source, video_id, first_watched_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(username, source, video_id) DO UPDATE SET
        title = excluded.title, source_name = excluded.source_name, cover = excluded.cover, year = excluded.year,
        episode_index = excluded.episode_index, total_episodes = excluded.total_episodes, group_label = excluded.group_label,
        group_index = excluded.group_index, group_total = excluded.group_total, position = excluded.position,
        duration = excluded.duration, last_watched_at = excluded.last_watched_at`,
        ...values,
        username,
        randomUUID(),
        session.source,
        session.video_id,
        session.started_at,
      );
      const historyId = (
        (await this.d1.get(
          'SELECT id FROM watch_history WHERE username = ? AND source = ? AND video_id = ?',
          username,
          session.source,
          session.video_id,
        )) as { id: string }
      ).id;
      return { historyId, levelUp };
    })();
  }

  async getWatchHistoryPage(
    userName: string,
    query: WatchHistoryQuery,
  ): Promise<WatchHistoryEntry[]> {
    const conditions = ['username = ?'];
    const params: (string | number)[] = [normalizeUsername(userName)];
    if (query.cursor) {
      conditions.push(
        '(last_watched_at < ? OR (last_watched_at = ? AND id < ?))',
      );
      params.push(
        query.cursor.lastWatchedAt,
        query.cursor.lastWatchedAt,
        query.cursor.id,
      );
    }
    const keyword = normalizePlaybackSearchKeyword(query.keyword);
    if (keyword) {
      conditions.push("title LIKE ? ESCAPE '!'");
      params.push(buildPlaybackSearchLikePattern(keyword));
    }
    params.push(query.limit);
    const rows = (await this.d1.all(
      `SELECT id, source, video_id, title, source_name, cover, year, episode_index,
      total_episodes, group_label, group_index, group_total, position, duration, first_watched_at, last_watched_at
      FROM watch_history WHERE ${conditions.join(' AND ')} ORDER BY last_watched_at DESC, id DESC LIMIT ?`,
      ...params,
    )) as WatchHistoryEntry[];
    return rows.map((row) => ({
      ...row,
      group_label: row.group_label ?? undefined,
      group_index: row.group_index ?? undefined,
      group_total: row.group_total ?? undefined,
    }));
  }

  async deleteWatchHistoryEntry(userName: string, id: string): Promise<void> {
    await this.d1.run(
      'DELETE FROM watch_history WHERE username = ? AND id = ?',
      normalizeUsername(userName),
      id,
    );
  }

  async deletePlaybackSessionsBefore(updatedBefore: number): Promise<number> {
    const cutoff = Number.isFinite(updatedBefore)
      ? Math.max(0, Math.floor(updatedBefore))
      : 0;
    const select = this.d1.prepare(
      'SELECT username, id FROM playback_sessions WHERE updated_at < ? ORDER BY updated_at LIMIT ?',
    );
    const deleteBuckets = this.d1.prepare(
      'DELETE FROM playback_watch_buckets WHERE username = ? AND session_id = ?',
    );
    const deleteSession = this.d1.prepare(
      'DELETE FROM playback_sessions WHERE username = ? AND id = ?',
    );
    const batch = this.d1.transaction(async () => {
      const rows = (await select.all(
        cutoff,
        PLAYBACK_RETENTION_BATCH_SIZE,
      )) as {
        username: string;
        id: string;
      }[];
      for (const row of rows) {
        await deleteBuckets.run(row.username, row.id);
        await deleteSession.run(row.username, row.id);
      }
      return rows.length;
    });
    return runPlaybackRetention(async () => batch());
  }

  async getPlaybackWatchTotals(
    userName: string,
    since: number,
  ): Promise<PlaybackWatchTotals> {
    const username = normalizeUsername(userName);
    const periodStart = Number.isFinite(since)
      ? Math.max(0, Math.floor(since))
      : 0;
    const row = (await this.d1.get(
      `SELECT
          COALESCE(SUM(CASE WHEN watch_seconds > 0 THEN watch_seconds ELSE 0 END), 0) AS total_watch_seconds,
          COALESCE(SUM(CASE WHEN started_at >= ? AND watch_seconds > 0 THEN watch_seconds ELSE 0 END), 0) AS period_watch_seconds
        FROM playback_sessions
        WHERE username = ?`,
      periodStart,
      username,
    )) as PlaybackWatchTotalsRow | undefined;

    return {
      totalWatchSeconds: Number(row?.total_watch_seconds || 0),
      periodWatchSeconds: Number(row?.period_watch_seconds || 0),
    };
  }

  async getPlaybackSourceUsage(
    start: number,
    end: number,
    userName?: string,
  ): Promise<PlaybackSourceUsage[]> {
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
      return [];
    const personal = userName !== undefined;
    const params = personal
      ? [normalizeUsername(userName), start, end]
      : [start, end];
    const rows = (await this.d1.all(
      sourceUsageSql(personal, 'sqlite'),
      ...params,
    )) as AggregatedSourceUsageRow[];
    return sourceUsageFromAggregates(rows);
  }

  async getPlaybackPeriodSessions(
    userName: string,
    start: number,
    end: number,
  ): Promise<PlaybackPeriodSession[]> {
    const username = normalizeUsername(userName);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
      return [];
    return (await this.d1.all(
      `SELECT source, video_id, episode_index, title, cover, year, started_at, ended_at, watch_seconds
        FROM playback_sessions
        WHERE username = ? AND started_at >= ? AND started_at < ? AND watch_seconds > 0`,
      username,
      start,
      end,
    )) as PlaybackPeriodSession[];
  }

  async hasPlaybackAnnualActivity(
    userName: string,
    start: number,
    end: number,
  ): Promise<boolean> {
    const row = await this.d1.get(
      ANNUAL_MESSAGE_EXISTS_SQL,
      normalizeUsername(userName),
      start,
      end,
    );
    return !!row;
  }

  async getPlaybackAnnualData(
    userName: string,
    start: number,
    end: number,
  ): Promise<PlaybackAnnualData> {
    const username = normalizeUsername(userName);
    const earliest = (await this.d1.get(ANNUAL_EARLIEST_SQL, username)) as
      | { started_at: number }
      | undefined;
    const earliestStartedAt = earliest?.started_at ?? null;
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
      return { sessions: [], buckets: [], earliestStartedAt };
    const sessions = (await this.d1.all(
      ANNUAL_SESSIONS_SQL,
      username,
      end,
      start,
      username,
      start,
      end,
      username,
    )) as PlaybackAnnualData['sessions'];
    const buckets = (await this.d1.all(
      ANNUAL_BUCKETS_SQL,
      username,
      start,
      end,
    )) as PlaybackAnnualData['buckets'];
    return { sessions, buckets, earliestStartedAt };
  }

  async recordSourceHealthSearchBatch(
    rows: SourceHealthSearchDelta[],
  ): Promise<void> {
    if (rows.length === 0) return;
    const count = (value: number) =>
      Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
    await this.d1.transaction(async () => {
      const statement = this.d1.prepare(`INSERT INTO source_health_search (
        source, bucket_date, ok_count, empty_count, error_count, latency_ms_sum, latency_samples, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(source, bucket_date) DO UPDATE SET
        ok_count = ok_count + excluded.ok_count,
        empty_count = empty_count + excluded.empty_count,
        error_count = error_count + excluded.error_count,
        latency_ms_sum = latency_ms_sum + excluded.latency_ms_sum,
        latency_samples = latency_samples + excluded.latency_samples,
        updated_at = excluded.updated_at`);
      const now = Date.now();
      for (const row of rows) {
        const source = row.source.trim().slice(0, 191);
        if (!source) continue;
        await statement.run(
          source,
          row.bucketDate,
          count(row.okCount),
          count(row.emptyCount),
          count(row.errorCount),
          Number.isFinite(row.latencyMsSum) && row.latencyMsSum >= 0
            ? row.latencyMsSum
            : 0,
          count(row.latencySamples),
          now,
        );
      }
    })();
  }

  async recordSourcePlayReport(input: SourcePlayReportInput): Promise<void> {
    const source = input.source.trim().slice(0, 191);
    const reporter = input.reporter.trim().slice(0, 191);
    if (!source || !reporter) return;
    await this.d1.run(
      `INSERT INTO source_health_play (
      source, bucket_date, reporter, success_count, failure_count, probe_success_count, probe_failure_count, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(source, bucket_date, reporter) DO UPDATE SET
      success_count = success_count + excluded.success_count,
      failure_count = failure_count + excluded.failure_count,
      probe_success_count = probe_success_count + excluded.probe_success_count,
      probe_failure_count = probe_failure_count + excluded.probe_failure_count,
      updated_at = excluded.updated_at`,
      source,
      input.bucketDate,
      reporter,
      !input.probe && input.success ? 1 : 0,
      !input.probe && !input.success ? 1 : 0,
      input.probe && input.success ? 1 : 0,
      input.probe && !input.success ? 1 : 0,
      Date.now(),
    );
  }

  async getSourceHealthSearchDaily(
    sinceDate: string,
  ): Promise<SourceHealthSearchDaily[]> {
    return (await this.d1.all(
      `SELECT source, bucket_date AS bucketDate,
      ok_count AS okCount, empty_count AS emptyCount, error_count AS errorCount,
      latency_ms_sum AS latencyMsSum, latency_samples AS latencySamples
    FROM source_health_search WHERE bucket_date >= ?
    ORDER BY bucket_date ASC, source ASC`,
      sinceDate,
    )) as SourceHealthSearchDaily[];
  }

  async getSourcePlayReporterDaily(
    sinceDate: string,
  ): Promise<SourcePlayReporterDaily[]> {
    return (await this.d1.all(
      `SELECT source, bucket_date AS bucketDate,
      SUM(CASE WHEN ${SOURCE_PLAY_SUCCESS_SQL} THEN 1 ELSE 0 END) AS successReporterDays,
      SUM(CASE WHEN ${SOURCE_PLAY_FAILURE_SQL} THEN 1 ELSE 0 END) AS failureReporterDays
    FROM source_health_play WHERE bucket_date >= ?
    GROUP BY source, bucket_date
    ORDER BY bucket_date ASC, source ASC`,
      sinceDate,
    )) as SourcePlayReporterDaily[];
  }

  async getSourcePlayReporterSummary(
    sinceDate: string,
  ): Promise<SourcePlayReporterSummary[]> {
    return (await this.d1.all(
      `SELECT source,
      SUM(CASE WHEN ${SOURCE_PLAY_SUCCESS_SQL} THEN 1 ELSE 0 END) AS successReporterDays,
      SUM(CASE WHEN ${SOURCE_PLAY_FAILURE_SQL} THEN 1 ELSE 0 END) AS failureReporterDays,
      MAX(CASE WHEN ${SOURCE_PLAY_SUCCESS_SQL} THEN bucket_date ELSE NULL END) AS lastSuccessDate
    FROM source_health_play WHERE bucket_date >= ?
    GROUP BY source
    ORDER BY source ASC`,
      sinceDate,
    )) as SourcePlayReporterSummary[];
  }

  async recordCategoryHealth(row: CategoryHealthRow): Promise<void> {
    await this.d1.run(
      `INSERT INTO category_health (
        category_query, bucket_date, ok_count, empty_count, error_count, latency_ms_sum, latency_samples, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(category_query, bucket_date) DO UPDATE SET
        ok_count = ok_count + excluded.ok_count,
        empty_count = empty_count + excluded.empty_count,
        error_count = error_count + excluded.error_count,
        latency_ms_sum = latency_ms_sum + excluded.latency_ms_sum,
        latency_samples = latency_samples + excluded.latency_samples,
        updated_at = excluded.updated_at`,
      row.query,
      row.bucketDate,
      row.okCount,
      row.emptyCount,
      row.errorCount,
      row.latencyMsSum,
      row.latencySamples,
      Date.now(),
    );
  }

  async getCategoryHealthDaily(
    sinceDate: string,
  ): Promise<CategoryHealthRow[]> {
    return (await this.d1.all(
      `SELECT category_query AS query, bucket_date AS bucketDate,
        ok_count AS okCount, empty_count AS emptyCount, error_count AS errorCount,
        latency_ms_sum AS latencyMsSum, latency_samples AS latencySamples
      FROM category_health WHERE bucket_date >= ?
      ORDER BY bucket_date ASC, category_query ASC`,
      sinceDate,
    )) as CategoryHealthRow[];
  }

  async purgeCategoryHealthBefore(beforeDate: string): Promise<void> {
    await this.d1.run(
      'DELETE FROM category_health WHERE bucket_date < ?',
      beforeDate,
    );
  }

  async recordSourceSmoothReport(
    input: SourceSmoothReportInput,
  ): Promise<void> {
    await this.d1.run(
      `INSERT INTO source_health_smooth (
        source, bucket_date, reporter, route_mode, media_type,
        watch_ms, stall_ms, stall_count, unknown_ms, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(source, bucket_date, reporter, route_mode, media_type) DO UPDATE SET
        watch_ms = watch_ms + excluded.watch_ms,
        stall_ms = stall_ms + excluded.stall_ms,
        stall_count = stall_count + excluded.stall_count,
        unknown_ms = unknown_ms + excluded.unknown_ms,
        updated_at = excluded.updated_at`,
      input.source,
      input.bucketDate,
      input.reporter,
      input.routeMode,
      input.mediaType,
      input.watchMs,
      input.stallMs,
      input.stallCount,
      input.unknownMs,
      Date.now(),
    );
  }

  async getSourceSmoothReporterDaily(
    sinceDate: string,
  ): Promise<SourceSmoothReporterDaily[]> {
    return (await this.d1.all(
      `SELECT source, bucket_date AS bucketDate, reporter,
        SUM(watch_ms) AS watchMs, SUM(stall_ms) AS stallMs, SUM(stall_count) AS stallCount
      FROM source_health_smooth WHERE bucket_date >= ?
      GROUP BY source, bucket_date, reporter
      ORDER BY bucket_date ASC, source ASC, reporter ASC`,
      sinceDate,
    )) as SourceSmoothReporterDaily[];
  }

  async getSourceSmoothBreakdown(
    sinceDate: string,
  ): Promise<SourceSmoothBreakdownItem[]> {
    return (await this.d1.all(
      `SELECT source, route_mode AS routeMode, media_type AS mediaType,
        SUM(watch_ms) AS watchMs, SUM(stall_ms) AS stallMs, SUM(stall_count) AS stallCount,
        SUM(unknown_ms) AS unknownMs, COUNT(*) AS reporterDays
      FROM source_health_smooth WHERE bucket_date >= ?
      GROUP BY source, route_mode, media_type
      ORDER BY source ASC, route_mode ASC, media_type ASC`,
      sinceDate,
    )) as SourceSmoothBreakdownItem[];
  }

  async purgeSourceHealthBefore(beforeDate: string): Promise<void> {
    await this.d1.transaction(async () => {
      await this.d1.run(
        'DELETE FROM source_health_search WHERE bucket_date < ?',
        beforeDate,
      );
      await this.d1.run(
        'DELETE FROM source_health_play WHERE bucket_date < ?',
        beforeDate,
      );
      await this.d1.run(
        'DELETE FROM source_health_smooth WHERE bucket_date < ?',
        beforeDate,
      );
    })();
  }

  async recordSourceProxyFailureBatch(
    rows: SourceProxyFailureDelta[],
  ): Promise<void> {
    if (!rows.length) return;
    const statement = this.d1.prepare(
      `INSERT INTO source_proxy_failures (source, bucket_date, reason, failure_count, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(source, bucket_date, reason) DO UPDATE SET
         failure_count = failure_count + excluded.failure_count,
         updated_at = excluded.updated_at`,
    );
    await this.d1.transaction(async () => {
      const now = Date.now();
      for (const row of rows) {
        await statement.run(
          row.source,
          row.bucketDate,
          row.reason,
          row.failureCount,
          now,
        );
      }
    })();
  }

  async getSourceProxyFailures(
    sinceDate: string,
  ): Promise<SourceProxyFailureItem[]> {
    return (await this.d1.all(
      `SELECT source, reason, SUM(failure_count) AS failureCount
       FROM source_proxy_failures WHERE bucket_date >= ?
       GROUP BY source, reason ORDER BY source ASC, reason ASC`,
      sinceDate,
    )) as SourceProxyFailureItem[];
  }

  async purgeSourceProxyFailuresBefore(beforeDate: string): Promise<void> {
    await this.d1.run(
      'DELETE FROM source_proxy_failures WHERE bucket_date < ?',
      beforeDate,
    );
  }

  async recordSourceRouteStat(input: SourceRouteStatInput): Promise<void> {
    const source = input.source.trim().slice(0, 191);
    if (!source) return;
    const routeMode =
      SOURCE_ROUTE_STAT_STORAGE_MODES[input.routeMode][input.phase];
    const eventAt = Number.isFinite(input.eventAt) ? input.eventAt : Date.now();
    const bucketDate = new Date(eventAt).toISOString().slice(0, 10);
    const successIncrement = input.success ? 1 : 0;
    const failureIncrement = input.success ? 0 : 1;

    await this.d1.run(
      `INSERT INTO source_route_stats (
          source, route_mode, bucket_date, success_count, failure_count, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(source, route_mode, bucket_date) DO UPDATE SET
          success_count = success_count + excluded.success_count,
          failure_count = failure_count + excluded.failure_count,
          updated_at = excluded.updated_at`,
      source,
      routeMode,
      bucketDate,
      successIncrement,
      failureIncrement,
      Date.now(),
    );
  }

  async getSourceRouteStats(
    sinceDate: string,
  ): Promise<SourceRouteStatsItem[]> {
    const rows = (await this.d1.all(
      `SELECT
          source,
          route_mode,
          COALESCE(SUM(success_count), 0) AS success_count,
          COALESCE(SUM(failure_count), 0) AS failure_count
        FROM source_route_stats
        WHERE bucket_date >= ?
        GROUP BY source, route_mode`,
      sinceDate,
    )) as SourceRouteStatsRow[];

    return rows
      .filter((row) =>
        Object.values(SOURCE_ROUTE_STAT_STORAGE_MODES).some((modes) =>
          Object.values(modes).some((mode) => mode === row.route_mode),
        ),
      )
      .map((row) => ({
        source: row.source,
        routeMode: row.route_mode.startsWith('server-') ? 'server' : 'browser',
        phase: row.route_mode.includes('-fb-') ? 'fallback' : 'primary',
        successCount: Number(row.success_count || 0),
        failureCount: Number(row.failure_count || 0),
      }));
  }

  async purgeSourceRouteStatsBefore(beforeDate: string): Promise<void> {
    await this.d1.run(
      'DELETE FROM source_route_stats WHERE bucket_date < ?',
      beforeDate,
    );
  }

  async getAllSourceRouteStatBuckets(): Promise<SourceRouteStatsBucket[]> {
    const rows = (await this.d1
      .all(`SELECT source, route_mode, bucket_date, success_count, failure_count
        FROM source_route_stats
        ORDER BY bucket_date ASC, source ASC, route_mode ASC`)) as (SourceRouteStatsRow & {
      bucket_date: string;
    })[];

    return rows
      .filter((row) =>
        Object.values(SOURCE_ROUTE_STAT_STORAGE_MODES).some((modes) =>
          Object.values(modes).some((mode) => mode === row.route_mode),
        ),
      )
      .map((row) => ({
        source: row.source,
        routeMode: row.route_mode as SourceRouteStatsBucket['routeMode'],
        bucketDate: row.bucket_date,
        successCount: Number(row.success_count || 0),
        failureCount: Number(row.failure_count || 0),
      }));
  }
}
