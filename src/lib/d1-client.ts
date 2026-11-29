import 'server-only';

import { getCloudflareContext } from '@opennextjs/cloudflare';

export interface D1RunResult {
  changes: number;
  lastInsertRowid: number;
}

export interface D1DatabaseLike {
  prepare(sql: string): {
    bind(...params: unknown[]): {
      first<T = Record<string, unknown>>(): Promise<T | null>;
      all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
      run(): Promise<{ meta?: { changes?: number; last_row_id?: number } }>;
    };
  };
  exec(sql: string): Promise<unknown>;
}

export async function getD1Database(): Promise<D1DatabaseLike> {
  const ctx = await getCloudflareContext({ async: true });
  const db = (ctx.env as { DB?: D1DatabaseLike }).DB;
  if (!db) {
    throw new Error('Cloudflare D1 binding "DB" is not configured');
  }
  return db;
}

export class D1Runner {
  async get<T = Record<string, unknown>>(
    sql: string,
    ...params: unknown[]
  ): Promise<T | undefined> {
    const db = await getD1Database();
    const row = await db
      .prepare(sql)
      .bind(...params)
      .first<T>();
    return row ?? undefined;
  }

  async all<T = Record<string, unknown>>(
    sql: string,
    ...params: unknown[]
  ): Promise<T[]> {
    const db = await getD1Database();
    const res = await db
      .prepare(sql)
      .bind(...params)
      .all<T>();
    return res.results ?? [];
  }

  async run(sql: string, ...params: unknown[]): Promise<D1RunResult> {
    const db = await getD1Database();
    const res = await db
      .prepare(sql)
      .bind(...params)
      .run();
    return {
      changes: res.meta?.changes ?? 0,
      lastInsertRowid: res.meta?.last_row_id ?? 0,
    };
  }

  async exec(sql: string): Promise<void> {
    const db = await getD1Database();
    await db.exec(sql);
  }

  prepare(sql: string) {
    return {
      reader: /^\s*(?:SELECT|WITH|PRAGMA|EXPLAIN)\b/i.test(sql),
      get: <T = Record<string, unknown>>(...params: unknown[]) =>
        this.get<T>(sql, ...params),
      all: <T = Record<string, unknown>>(...params: unknown[]) =>
        this.all<T>(sql, ...params),
      run: (...params: unknown[]) => this.run(sql, ...params),
    };
  }

  pragma(_sql: string, _options?: unknown): unknown {
    return undefined;
  }

  transaction<A extends unknown[], R>(
    fn: (...args: A) => Promise<R>,
  ): (...args: A) => Promise<R> {
    return fn;
  }
}
