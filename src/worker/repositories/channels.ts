import { z } from 'zod';
import { channelRowSchema } from '../../shared/schemas.ts';
import { notExpired } from '../db/retention.ts';
import { execute, queryAll, queryFirst } from '../db/query.ts';

export type ChannelRow = z.infer<typeof channelRowSchema>;

const storedChannelSchema = channelRowSchema.extend({
  pushEnabled: z
    .number()
    .int()
    .transform((flag) => flag === 1),
});

export type ChannelSettings = {
  name: string;
  retentionDays: number | null;
  pushEnabled: boolean;
};

const channelSettingsSchema = z.object({
  name: z.string(),
  retentionDays: z.number().int().nullable(),
  pushEnabled: z
    .number()
    .int()
    .transform((flag) => flag === 1),
});

export type NewChannel = {
  id: string;
  name: string;
  retentionDays: number | null;
  createdAt: number;
};

// What counts as an expired notification, so counts match what the list shows.
export type RetentionContext = {
  now: number;
  defaultRetentionDays: number;
};

const countSchema = z.object({ total: z.number().int() });
const channelRefSchema = z.object({
  channelId: z.string(),
  channelName: z.string(),
  pushEnabled: z
    .number()
    .int()
    .transform((flag) => flag === 1),
});
export type ChannelRef = z.infer<typeof channelRefSchema>;

const SELECT_WITH_COUNT = `
  SELECT c.id, c.name, c.retention_days AS retentionDays, c.push_enabled AS pushEnabled,
    c.created_at AS createdAt,
    COUNT(n.id) AS notificationCount
  FROM channels c
  LEFT JOIN notifications n
    ON n.channel_id = c.id AND ${notExpired('?1', '?2')}`;

export class ChannelRepository {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  list({ now, defaultRetentionDays }: RetentionContext): Promise<ChannelRow[]> {
    return queryAll(
      this.db
        .prepare(`${SELECT_WITH_COUNT} GROUP BY c.id ORDER BY c.name COLLATE NOCASE`)
        .bind(now, defaultRetentionDays),
      storedChannelSchema,
    );
  }

  find(id: string, { now, defaultRetentionDays }: RetentionContext): Promise<ChannelRow | null> {
    return queryFirst(
      this.db
        .prepare(`${SELECT_WITH_COUNT} WHERE c.id = ?3 GROUP BY c.id`)
        .bind(now, defaultRetentionDays, id),
      storedChannelSchema,
    );
  }

  findRef(id: string): Promise<ChannelRef | null> {
    return queryFirst(
      this.db
        .prepare(
          'SELECT id AS channelId, name AS channelName, push_enabled AS pushEnabled FROM channels WHERE id = ?',
        )
        .bind(id),
      channelRefSchema,
    );
  }

  findSettings(id: string): Promise<ChannelSettings | null> {
    return queryFirst(
      this.db
        .prepare(
          'SELECT name, retention_days AS retentionDays, push_enabled AS pushEnabled FROM channels WHERE id = ?',
        )
        .bind(id),
      channelSettingsSchema,
    );
  }

  async count(): Promise<number> {
    const row = await queryFirst(
      this.db.prepare('SELECT COUNT(*) AS total FROM channels'),
      countSchema,
    );
    return row?.total ?? 0;
  }

  // Returns false when the name is already taken.
  async create(channel: NewChannel): Promise<boolean> {
    const changes = await execute(
      this.db
        .prepare(
          `INSERT INTO channels (id, name, retention_days, created_at) VALUES (?, ?, ?, ?)
           ON CONFLICT DO NOTHING`,
        )
        .bind(channel.id, channel.name, channel.retentionDays, channel.createdAt),
    );
    return changes === 1;
  }

  // Returns false when the name is already taken by another channel.
  async update(id: string, settings: ChannelSettings): Promise<boolean> {
    const changes = await execute(
      this.db
        .prepare(
          `UPDATE OR IGNORE channels SET name = ?, retention_days = ?, push_enabled = ?
           WHERE id = ?`,
        )
        .bind(settings.name, settings.retentionDays, settings.pushEnabled ? 1 : 0, id),
    );
    return changes === 1;
  }

  // `changes` also counts the rows removed by the cascade, so any positive count
  // means the channel existed.
  async delete(id: string): Promise<boolean> {
    return (await execute(this.db.prepare('DELETE FROM channels WHERE id = ?').bind(id))) > 0;
  }
}
