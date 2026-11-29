import type { D1Runner } from './d1-client';

import {
  type ResourceLeaseAdmission,
  type ResourceLeaseLimit,
  type SharedResourceStore,
  pruneResourceBatches,
} from '@/lib/shared-resource-store';

export class D1ResourceStore implements SharedResourceStore {
  constructor(private readonly database: D1Runner) {}

  async getCooldown(key: string): Promise<number> {
    const row = (await this.database.get(
      'SELECT reset_at FROM shared_resource_usage WHERE resource_key = ?',
      key,
    )) as { reset_at: number } | undefined;
    return row?.reset_at ?? 0;
  }

  async extendCooldown(key: string, until: number): Promise<number> {
    const row = (await this.database.get(
      'INSERT INTO shared_resource_usage (resource_key, used, reset_at) VALUES (?, 0, ?) ON CONFLICT(resource_key) DO UPDATE SET reset_at = MAX(reset_at, excluded.reset_at) RETURNING reset_at',
      key,
      until,
    )) as { reset_at: number };
    return row.reset_at;
  }

  async consume(
    key: string,
    amount: number,
    limit: number,
    windowMs: number,
    now: number,
  ) {
    await this.database.run(
      'INSERT OR IGNORE INTO shared_resource_usage (resource_key, used, reset_at) VALUES (?, 0, ?)',
      key,
      now + windowMs,
    );
    const row = (await this.database.get(
      'SELECT used, reset_at FROM shared_resource_usage WHERE resource_key = ?',
      key,
    )) as { used: number; reset_at: number };
    const used = row.reset_at <= now ? 0 : row.used;
    const resetAt = row.reset_at <= now ? now + windowMs : row.reset_at;
    const allowed = used + amount <= limit;
    if (allowed) {
      await this.database.run(
        'UPDATE shared_resource_usage SET used = ?, reset_at = ? WHERE resource_key = ?',
        used + amount,
        resetAt,
        key,
      );
    }
    return { allowed, retryAfterMs: Math.max(1, resetAt - now) };
  }

  async acquireLeases(
    resources: readonly ResourceLeaseLimit[],
    token: string,
    now: number,
    until: number,
  ): Promise<ResourceLeaseAdmission> {
    const keys = [...new Set(resources.map(({ key }) => key))].sort();
    if (!keys.length) return { allowed: true };
    const placeholders = keys.map(() => '?').join(', ');
    await this.database.run(
      `DELETE FROM shared_resource_leases WHERE resource_key IN (${placeholders}) AND expires_at <= ?`,
      ...keys,
      now,
    );
    const rows = (await this.database.all(
      `SELECT resource_key, COUNT(*) AS total, MIN(expires_at) AS earliest FROM shared_resource_leases WHERE resource_key IN (${placeholders}) GROUP BY resource_key`,
      ...keys,
    )) as Array<{
      resource_key: string;
      total: number;
      earliest: number;
    }>;
    const usage = new Map(rows.map((row) => [row.resource_key, row]));
    for (const { key, limit } of resources) {
      const row = usage.get(key);
      if ((row?.total ?? 0) >= limit) {
        return {
          allowed: false,
          rejectedKey: key,
          retryAfterMs: Math.max(1, (row?.earliest ?? until) - now),
        };
      }
    }
    await this.database.run(
      `INSERT INTO shared_resource_leases (resource_key, token, expires_at) VALUES ${keys.map(() => '(?, ?, ?)').join(', ')}`,
      ...keys.flatMap((key) => [key, token, until]),
    );
    return { allowed: true };
  }

  async renewLeases(
    keys: readonly string[],
    token: string,
    now: number,
    until: number,
  ) {
    const sorted = [...new Set(keys)].sort();
    if (!sorted.length) return true;
    const result = await this.database.run(
      `UPDATE shared_resource_leases SET expires_at = ? WHERE resource_key IN (${sorted.map(() => '?').join(', ')}) AND token = ? AND expires_at > ?`,
      until,
      ...sorted,
      token,
      now,
    );
    return result.changes === sorted.length;
  }

  async releaseLeases(keys: readonly string[], token: string) {
    if (!keys.length) return;
    await this.database.run(
      `DELETE FROM shared_resource_leases WHERE resource_key IN (${keys.map(() => '?').join(', ')}) AND token = ?`,
      ...keys,
      token,
    );
  }

  async prune(now: number) {
    await pruneResourceBatches(async (limit) => {
      const deletedLeases = (
        await this.database.run(
          'DELETE FROM shared_resource_leases WHERE rowid IN (SELECT rowid FROM shared_resource_leases WHERE expires_at <= ? LIMIT ?)',
          now,
          limit,
        )
      ).changes;
      const deletedUsage = (
        await this.database.run(
          'DELETE FROM shared_resource_usage WHERE resource_key IN (SELECT resource_key FROM shared_resource_usage WHERE reset_at <= ? LIMIT ?)',
          now,
          limit,
        )
      ).changes;
      return Math.max(deletedLeases, deletedUsage);
    });
  }
}
