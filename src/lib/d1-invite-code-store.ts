import type { InviteCode } from '@/features/admin/services/inviteCodes';
import {
  type InviteCodeBatchCreateResult,
  type InviteCodePurge,
  type InviteCodeQuery,
  type InviteCodeRow,
  INVITE_ACTIVE_SQL,
  INVITE_INSERT_SQL,
  inviteFromRow,
  invitePage,
  invitePageStatements,
  invitePurgeStatement,
  inviteValues,
  MAX_INVITE_CODES,
} from '@/lib/invite-code-storage';

import type { D1Runner } from './d1-client';

export class D1InviteCodeStore {
  constructor(private readonly db: D1Runner) {}

  async all(): Promise<InviteCode[]> {
    return (
      (await this.db.all(
        'SELECT * FROM invite_codes ORDER BY created_at DESC, code DESC',
      )) as InviteCodeRow[]
    ).map(inviteFromRow);
  }

  async count(): Promise<number> {
    return (
      (await this.db.get('SELECT COUNT(*) AS total FROM invite_codes')) as {
        total: number;
      }
    ).total;
  }

  async countActive(now = Date.now()): Promise<number> {
    return (
      (await this.db.get(
        `SELECT COUNT(*) AS total FROM invite_codes WHERE ${INVITE_ACTIVE_SQL}`,
        now,
      )) as { total: number }
    ).total;
  }

  async page(query: InviteCodeQuery) {
    const now = Date.now();
    const sql = invitePageStatements(query, now);
    const active = await this.countActive(now);
    const total = await this.count();
    return invitePage(
      (await this.db.all(sql.rows, ...sql.params)) as InviteCodeRow[],
      (
        (await this.db.get(sql.count, ...sql.countParams)) as {
          total: number;
        }
      ).total,
      active,
      total - active,
      query,
    );
  }

  async create(items: InviteCode[]): Promise<InviteCodeBatchCreateResult> {
    if (new Set(items.map((item) => item.code)).size !== items.length)
      return 'exists';
    const now = Date.now();
    const remaining = MAX_INVITE_CODES - (await this.countActive(now));
    if (remaining <= 0) return 'limit';
    const selected = items.slice(0, remaining);
    const existing = this.db.prepare(
      `SELECT 1 FROM invite_codes WHERE code = ? AND ${INVITE_ACTIVE_SQL}`,
    );
    for (const item of selected) {
      if (await existing.get(item.code, now)) return 'exists';
    }
    const remove = this.db.prepare('DELETE FROM invite_codes WHERE code = ?');
    const insert = this.db.prepare(INVITE_INSERT_SQL);
    for (const item of selected) {
      await remove.run(item.code);
      await insert.run(...inviteValues(item));
    }
    return { codes: selected.map((item) => item.code) };
  }

  async delete(code: string): Promise<boolean> {
    return (
      (await this.db.run('DELETE FROM invite_codes WHERE code = ?', code))
        .changes > 0
    );
  }

  async purge(options: InviteCodePurge): Promise<number> {
    const { sql, params } = invitePurgeStatement(options);
    return (await this.db.run(sql, ...params)).changes;
  }

  async reserve(code: string): Promise<boolean> {
    return (
      (
        await this.db.run(
          `UPDATE invite_codes SET used_count = used_count + 1 WHERE code = ? AND ${INVITE_ACTIVE_SQL}`,
          code,
          Date.now(),
        )
      ).changes > 0
    );
  }

  async release(code: string): Promise<void> {
    await this.db.run(
      'UPDATE invite_codes SET used_count = used_count - 1 WHERE code = ? AND used_count > 0',
      code,
    );
  }
}
