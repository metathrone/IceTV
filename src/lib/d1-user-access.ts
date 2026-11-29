import { randomUUID } from 'crypto';

import { getOwnerUsername } from '@/lib/env.server';
import {
  canManageUserAccess,
  effectiveUserAccess,
  USER_ACCESS_UPSERT,
  UserAccess,
  userAccessFromRow,
  UserAccessGuard,
  UserAccessJoinedRow,
  userAccessListFromRows,
  UserAccessPatch,
  userAccessValues,
} from '@/lib/user-access';
import {
  accessNoticeAction,
  accessPermissionChanges,
  accessPermissions,
} from '@/lib/user-notice';
import {
  noticeInsert,
  settlePendingPermissionNotices,
} from '@/lib/user-notice-storage';
import { normalizeUsername } from '@/lib/username';
import type { AdminConfig } from '@/types/admin';

import type { D1Runner } from './d1-client';

export class D1UserAccess {
  constructor(private readonly db: D1Runner) {}

  async get(username: string): Promise<UserAccess | null> {
    username = normalizeUsername(username);
    const rows = (await this.db.all(
      'SELECT a.username, a.role, a.banned, a.enabled_apis, m.group_name FROM user_access a LEFT JOIN user_group_members m ON m.username = a.username WHERE a.username = ? AND (a.username = ? OR EXISTS (SELECT 1 FROM users WHERE users.username = a.username)) ORDER BY m.position, m.group_name',
      username,
      normalizeUsername(getOwnerUsername() || ''),
    )) as (Parameters<typeof userAccessFromRow>[0] & {
      group_name: string | null;
    })[];
    if (!rows[0])
      return username === normalizeUsername(getOwnerUsername() || '')
        ? effectiveUserAccess({ username, role: 'user' })
        : null;
    return userAccessFromRow(
      rows[0],
      rows.flatMap((row) => (row.group_name === null ? [] : [row.group_name])),
    );
  }

  async list(): Promise<UserAccess[]> {
    const rows = (await this.db.all(
      'SELECT a.username, a.role, a.banned, a.enabled_apis, m.group_name FROM user_access a LEFT JOIN user_group_members m ON m.username = a.username WHERE (a.username = ? OR EXISTS (SELECT 1 FROM users WHERE users.username = a.username)) ORDER BY a.username, m.position, m.group_name',
      normalizeUsername(getOwnerUsername() || ''),
    )) as UserAccessJoinedRow[];
    return userAccessListFromRows(rows);
  }

  async put(user: UserAccess): Promise<void> {
    const username = normalizeUsername(user.username);
    await this.db.run(USER_ACCESS_UPSERT.sqlite, ...userAccessValues(user));
    await this.db.run(
      'DELETE FROM user_group_members WHERE username = ?',
      username,
    );
    const insert = this.db.prepare(
      'INSERT INTO user_group_members (username, group_name, position) VALUES (?, ?, ?)',
    );
    const groups = [...new Set(user.tags || [])];
    for (let position = 0; position < groups.length; position++) {
      await insert.run(username, groups[position], position);
    }
  }

  async update(
    usernames: string[],
    patch: UserAccessPatch,
    guard?: UserAccessGuard,
  ): Promise<number> {
    const configRow = (await this.db.get(
      'SELECT config_json FROM admin_config WHERE id = 1',
    )) as { config_json: string } | undefined;
    const config = configRow
      ? (JSON.parse(configRow.config_json) as AdminConfig)
      : null;
    let count = 0;
    for (const username of [
      ...new Set(usernames.map(normalizeUsername)),
    ].sort()) {
      const user = await this.get(username);
      if (!user || !canManageUserAccess(user, guard)) continue;
      const next = effectiveUserAccess({ ...user, ...patch });
      await this.put(next);
      const change = accessNoticeAction(user, next);
      const payload = accessPermissionChanges(
        accessPermissions(user, config),
        accessPermissions(next, config),
      );
      const action =
        change === 'permissions-changed' && !payload ? null : change;
      if (action) {
        const now = Date.now();
        const settle = settlePendingPermissionNotices(username, now);
        await this.db.run(settle.sql, ...settle.params);
        const event = noticeInsert(
          'sqlite',
          username,
          randomUUID(),
          'account-change',
          action,
          action === 'permissions-changed' ? payload! : {},
          now,
        );
        await this.db.run(event.sql, ...event.params);
      }
      count++;
    }
    return count;
  }

  async removeGroup(group: string): Promise<void> {
    await this.db.run(
      'DELETE FROM user_group_members WHERE group_name = ?',
      group,
    );
  }

  async removeSource(source: string): Promise<void> {
    await this.removeSources([source]);
  }

  async removeSources(sources: string[]): Promise<void> {
    if (!sources.length) return;
    const removed = new Set(sources);
    const rows = (await this.db.all(
      'SELECT username, enabled_apis FROM user_access WHERE enabled_apis IS NOT NULL',
    )) as { username: string; enabled_apis: string }[];
    const update = this.db.prepare(
      'UPDATE user_access SET enabled_apis = ?, updated_at = ? WHERE username = ?',
    );
    const now = Date.now();
    for (const row of rows) {
      const before = JSON.parse(row.enabled_apis) as string[];
      const after = before.filter((key) => !removed.has(key));
      if (after.length !== before.length)
        await update.run(
          after.length ? JSON.stringify(after) : null,
          now,
          row.username,
        );
    }
  }

  async backfill(): Promise<void> {
    await this.db.run(
      "INSERT OR IGNORE INTO user_access (username, role, banned, updated_at) SELECT username, 'user', 0, ? FROM users",
      Date.now(),
    );
  }
}
