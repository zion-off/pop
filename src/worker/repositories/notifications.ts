import { z } from 'zod';
import { MS_PER_DAY } from '../../shared/limits.ts';
import { storedNotificationSchema, type StoredNotification } from '../../shared/schemas.ts';
import { execute, queryAll, queryFirst } from '../db/query.ts';

export type NewNotification = {
  channelId: string;
  title: string;
  message: string;
  createdAt: number;
};

export type NotificationQuery = {
  channelId: string | null;
  before: number | null;
  limit: number;
  now: number;
  defaultRetentionDays: number;
};

const insertedSchema = z.object({ id: z.number().int() });

// A notification is expired once it is older than its channel's retention, or
// the default retention when the channel has none. The arguments are the
// numbered placeholders that hold the current time and the default retention.
function notExpired(now: string, defaultDays: string): string {
  return `n.created_at >= ${now} - COALESCE(c.retention_days, ${defaultDays}) * ${MS_PER_DAY}`;
}

export class NotificationRepository {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  async insert(notification: NewNotification): Promise<number> {
    const row = await queryFirst(
      this.db
        .prepare(
          `INSERT INTO notifications (channel_id, title, message, created_at)
           VALUES (?, ?, ?, ?) RETURNING id`,
        )
        .bind(
          notification.channelId,
          notification.title,
          notification.message,
          notification.createdAt,
        ),
      insertedSchema,
    );
    if (row === null) throw new Error('Notification insert returned no row');
    return row.id;
  }

  // Fetches one row beyond the limit so the caller can tell if there is more.
  page(query: NotificationQuery): Promise<StoredNotification[]> {
    return queryAll(
      this.db
        .prepare(
          `SELECT n.id, n.channel_id AS channelId, c.name AS channelName, n.title, n.message,
             n.created_at AS createdAt
           FROM notifications n JOIN channels c ON c.id = n.channel_id
           WHERE (?1 IS NULL OR n.channel_id = ?1)
             AND (?2 IS NULL OR n.id < ?2)
             AND ${notExpired('?3', '?4')}
           ORDER BY n.id DESC LIMIT ?5`,
        )
        .bind(query.channelId, query.before, query.now, query.defaultRetentionDays, query.limit + 1),
      storedNotificationSchema,
    );
  }

  async delete(id: number): Promise<boolean> {
    return (await execute(this.db.prepare('DELETE FROM notifications WHERE id = ?').bind(id))) === 1;
  }

  clearChannel(channelId: string): Promise<number> {
    return execute(this.db.prepare('DELETE FROM notifications WHERE channel_id = ?').bind(channelId));
  }

  deleteExpired(now: number, defaultRetentionDays: number): Promise<number> {
    return execute(
      this.db
        .prepare(
          `DELETE FROM notifications WHERE id IN (
             SELECT n.id FROM notifications n JOIN channels c ON c.id = n.channel_id
             WHERE NOT (${notExpired('?1', '?2')})
           )`,
        )
        .bind(now, defaultRetentionDays),
    );
  }
}
