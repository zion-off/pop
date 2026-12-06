import { z } from 'zod';
import { execute, queryAll } from '../db/query.ts';

const storedSubscriptionSchema = z.object({
  endpoint: z.string(),
  p256dh: z.string(),
  auth: z.string(),
});
export type StoredSubscription = z.infer<typeof storedSubscriptionSchema>;

export class SubscriptionRepository {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  async upsert(subscription: StoredSubscription, now: number): Promise<void> {
    await execute(
      this.db
        .prepare(
          `INSERT INTO push_subscriptions (endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?)
           ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth`,
        )
        .bind(subscription.endpoint, subscription.p256dh, subscription.auth, now),
    );
  }

  list(): Promise<StoredSubscription[]> {
    return queryAll(
      this.db.prepare('SELECT endpoint, p256dh, auth FROM push_subscriptions'),
      storedSubscriptionSchema,
    );
  }

  async delete(endpoint: string): Promise<void> {
    await execute(
      this.db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(endpoint),
    );
  }
}
