import { z } from 'zod';
import {
  actionSchema,
  storedNotificationSchema,
  type NotificationFields,
  type StoredNotification,
} from '../../shared/schemas.ts';
import { notExpired } from '../db/retention.ts';
import { execute, queryAll, queryFirst } from '../db/query.ts';

export type NewNotification = NotificationFields;

export type NotificationQuery = {
  channelId: string | null;
  before: number | null;
  after: number | null;
  limit: number;
  now: number;
  defaultRetentionDays: number;
};

const insertedSchema = z.object({ id: z.number().int() });

// D1 returns the action as the JSON text it is stored as.
const storedRowSchema = storedNotificationSchema.extend({
  action: z
    .string()
    .transform((text) => JSON.parse(text) as unknown)
    .pipe(actionSchema)
    .nullable(),
});

// Rows shaped as StoredNotification. Callers add the WHERE clause.
const SELECT_STORED = `SELECT n.id, n.channel_id AS channelId, c.name AS channelName, n.title,
    n.message, n.url, n.reply_to AS replyTo, n.action, n.created_at AS createdAt
  FROM notifications n JOIN channels c ON c.id = n.channel_id`;

export class NotificationRepository {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  // Returns null when the channel no longer exists. The existence check is part of the insert, so
  // a channel deleted mid-send can't slip in between. A reply to a message that is not in the
  // channel is stored as no reply, as it would be had that message been deleted afterwards.
  async insert(notification: NewNotification): Promise<number | null> {
    const row = await queryFirst(
      this.bound(
        `INSERT INTO notifications (channel_id, title, message, url, reply_to, action, created_at)
         SELECT c.id, ?2, ?3, ?4,
           (SELECT r.id FROM notifications r WHERE r.id = ?5 AND r.channel_id = c.id), ?6, ?7
         FROM channels c WHERE c.id = ?1
         RETURNING id`,
        notification,
      ),
      insertedSchema,
    );
    return row?.id ?? null;
  }

  // Marks the ask answered and stores the answer, together or not at all. Returns null when the
  // ask is gone or already answered. The mark stays if the answer is later deleted, so an ask is
  // answered once. The insert runs only if the mark was just made (`changes()` counts the rows the
  // update changed), and the batch is one transaction, so two answers at once can't both get in.
  async insertAnswer(answer: NewNotification): Promise<number | null> {
    const [, inserted] = await this.db.batch([
      this.db
        .prepare(
          `UPDATE notifications SET action = json_set(action, '$.answeredAt', ?3)
           WHERE id = ?1 AND channel_id = ?2
             AND action ->> '$.type' = 'ask' AND action ->> '$.answeredAt' IS NULL`,
        )
        .bind(answer.replyTo, answer.channelId, answer.createdAt),
      this.bound(
        `INSERT INTO notifications (channel_id, title, message, url, reply_to, action, created_at)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE changes() = 1
         ON CONFLICT DO NOTHING
         RETURNING id`,
        answer,
      ),
    ]);
    const row = inserted?.results[0];
    return row === undefined ? null : insertedSchema.parse(row).id;
  }

  // Rows come newest first, or oldest first when paging forward with `after`.
  // Expired rows are never returned. Fetches one row beyond the limit so the
  // caller can tell if there is more.
  page(query: NotificationQuery): Promise<StoredNotification[]> {
    const order = query.after === null ? 'DESC' : 'ASC';
    const filters: string[] = [];
    const params: unknown[] = [];

    if (query.channelId !== null) {
      filters.push('n.channel_id = ?');
      params.push(query.channelId);
    }
    if (query.before !== null) {
      filters.push('n.id < ?');
      params.push(query.before);
    }
    if (query.after !== null) {
      filters.push('n.id > ?');
      params.push(query.after);
    }
    filters.push(notExpired('?', '?'));
    params.push(query.now, query.defaultRetentionDays, query.limit + 1);

    return queryAll(
      this.db
        .prepare(
          `${SELECT_STORED}
           WHERE ${filters.join(' AND ')}
           ORDER BY n.id ${order} LIMIT ?`,
        )
        .bind(...params),
      storedRowSchema,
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
      storedRowSchema,
    );
  }

  // Returns null when the ask has no answer, or its answer has expired.
  findAnswer(
    askId: number,
    now: number,
    defaultRetentionDays: number,
  ): Promise<StoredNotification | null> {
    return queryFirst(
      this.db
        .prepare(
          `${SELECT_STORED}
           WHERE n.reply_to = ?1 AND n.action ->> '$.type' = 'answer'
             AND ${notExpired('?2', '?3')}`,
        )
        .bind(askId, now, defaultRetentionDays),
      storedRowSchema,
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

  // Binds ?1 to ?7 as channel, title, message, url, reply_to, action, created_at, in that order.
  private bound(sql: string, notification: NewNotification): D1PreparedStatement {
    return this.db
      .prepare(sql)
      .bind(
        notification.channelId,
        notification.title,
        notification.message,
        notification.url,
        notification.replyTo,
        notification.action === null ? null : JSON.stringify(notification.action),
        notification.createdAt,
      );
  }
}
