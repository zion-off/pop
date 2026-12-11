import { z } from 'zod';
import { storedNotificationSchema, type StoredNotification } from '../../shared/schemas.ts';
import { notExpired } from '../db/retention.ts';
import { execute, queryAll, queryFirst } from '../db/query.ts';

export type NewNotification = {
  channelId: string;
  title: string;
  message: string;
  url: string | null;
  createdAt: number;
};

export type NotificationQuery = {
  channelId: string | null;
  before: number | null;
  after: number | null;
  limit: number;
  now: number;
  defaultRetentionDays: number;
};

const insertedSchema = z.object({ id: z.number().int() });

// Rows shaped as StoredNotification. Callers add the WHERE clause.
const SELECT_STORED = `SELECT n.id, n.channel_id AS channelId, c.name AS channelName, n.title,
    n.message, n.url, n.created_at AS createdAt
  FROM notifications n JOIN channels c ON c.id = n.channel_id`;

export class NotificationRepository {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  // Returns null when the channel no longer exists. The existence check is part of
  // the insert, so a channel deleted mid-send can't slip in between.
  async insert(notification: NewNotification): Promise<number | null> {
    const row = await queryFirst(
      this.db
        .prepare(
          `INSERT INTO notifications (channel_id, title, message, url, created_at)
           SELECT id, ?, ?, ?, ? FROM channels WHERE id = ? RETURNING id`,
        )
        .bind(
          notification.title,
          notification.message,
          notification.url,
          notification.createdAt,
          notification.channelId,
        ),
      insertedSchema,
    );
    return row?.id ?? null;
  }

  // Rows come newest first, or oldest first when paging forward with `after`.
  // Expired rows are never returned. Fetches one row beyond the limit so the
  // caller can tell if there is more.
  page(query: NotificationQuery): Promise<StoredNotification[]> {
    const order = query.after === null ? 'DESC' : 'ASC';
    return queryAll(
      this.db
        .prepare(
          `${SELECT_STORED}
           WHERE (?1 IS NULL OR n.channel_id = ?1)
             AND (?2 IS NULL OR n.id < ?2)
             AND (?3 IS NULL OR n.id > ?3)
             AND ${notExpired('?4', '?5')}
           ORDER BY n.id ${order} LIMIT ?6`,
        )
        .bind(
          query.channelId,
          query.before,
          query.after,
          query.now,
          query.defaultRetentionDays,
          query.limit + 1,
        ),
      storedNotificationSchema,
    );
  }

  // Returns null when the notification does not exist or has expired.
  find(id: number, now: number, defaultRetentionDays: number): Promise<StoredNotification | null> {
    return queryFirst(
      this.db
        .prepare(
          `${SELECT_STORED}
           WHERE n.id = ?1 AND ${notExpired('?2', '?3')}`,
        )
        .bind(id, now, defaultRetentionDays),
      storedNotificationSchema,
    );
  }

  async delete(id: number): Promise<boolean> {
    return (
      (await execute(this.db.prepare('DELETE FROM notifications WHERE id = ?').bind(id))) === 1
    );
  }

  clearChannel(channelId: string): Promise<number> {
    return execute(
      this.db.prepare('DELETE FROM notifications WHERE channel_id = ?').bind(channelId),
    );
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
