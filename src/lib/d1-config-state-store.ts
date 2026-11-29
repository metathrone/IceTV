import {
  type ConfigSubscription,
  type SubscriptionRow,
  SUBSCRIPTION_INSERT,
  subscriptionFromRow,
  subscriptionValues,
  validChannelNumber,
} from '@/lib/config-state';
import type { AdminConfig } from '@/types/admin';

import type { D1Runner } from './d1-client';

export class D1ConfigStateStore {
  constructor(private readonly db: D1Runner) {}

  async subscription(): Promise<ConfigSubscription> {
    return subscriptionFromRow(
      (await this.db.get('SELECT * FROM config_subscription WHERE id = 1')) as
        | SubscriptionRow
        | undefined,
    );
  }

  async saveSubscription(value: ConfigSubscription): Promise<void> {
    await this.db.run(
      `${SUBSCRIPTION_INSERT} ON CONFLICT(id) DO UPDATE SET url = excluded.url, auto_update = excluded.auto_update, last_check = excluded.last_check, config_file = excluded.config_file, failure_since = excluded.failure_since`,
      ...subscriptionValues(value),
    );
  }

  async counts(): Promise<Record<string, number>> {
    return Object.fromEntries(
      (
        (await this.db.all(
          'SELECT source_key, channel_number FROM live_source_state',
        )) as { source_key: string; channel_number: number }[]
      ).map((row) => [row.source_key, row.channel_number]),
    );
  }

  async setCount(key: string, count: number): Promise<void> {
    if (!validChannelNumber(count)) throw new Error('直播频道数无效');
    await this.db.run(
      'INSERT INTO live_source_state (source_key, channel_number, updated_at) VALUES (?, ?, ?) ON CONFLICT(source_key) DO UPDATE SET channel_number = excluded.channel_number, updated_at = excluded.updated_at',
      key,
      count,
      Date.now(),
    );
  }

  async prune(current: AdminConfig | null, next: AdminConfig): Promise<void> {
    const keys = new Set((next.LiveConfig || []).map((live) => live.key));
    for (const live of current?.LiveConfig || []) {
      if (!keys.has(live.key))
        await this.db.run(
          'DELETE FROM live_source_state WHERE source_key = ?',
          live.key,
        );
    }
  }
}
