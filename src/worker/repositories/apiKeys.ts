import { z } from 'zod';
import { apiKeySchema, type ApiKey } from '../../shared/schemas.ts';
import { execute, queryAll, queryFirst } from '../db/query.ts';

export type NewApiKey = {
  id: string;
  channelId: string;
  keyHash: string;
  hint: string;
  createdAt: number;
};

const listedKeySchema = apiKeySchema.extend({ channelId: z.string() });
export type ListedApiKey = z.infer<typeof listedKeySchema>;

const authenticatedKeySchema = z.object({
  keyId: z.string(),
  channelId: z.string(),
  channelName: z.string(),
  pushEnabled: z
    .number()
    .int()
    .transform((flag) => flag === 1),
});
export type AuthenticatedKey = z.infer<typeof authenticatedKeySchema>;

const revokedKeySchema = z.object({ channelId: z.string() });
const countSchema = z.object({ total: z.number().int() });

export class ApiKeyRepository {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  async insert(key: NewApiKey): Promise<void> {
    await execute(
      this.db
        .prepare(
          'INSERT INTO api_keys (id, channel_id, key_hash, hint, created_at) VALUES (?, ?, ?, ?, ?)',
        )
        .bind(key.id, key.channelId, key.keyHash, key.hint, key.createdAt),
    );
  }

  list(): Promise<ListedApiKey[]> {
    return queryAll(
      this.db.prepare(
        `SELECT id, channel_id AS channelId, hint, created_at AS createdAt, revoked_at AS revokedAt
         FROM api_keys ORDER BY created_at`,
      ),
      listedKeySchema,
    );
  }

  listByChannel(channelId: string): Promise<ApiKey[]> {
    return queryAll(
      this.db
        .prepare(
          `SELECT id, hint, created_at AS createdAt, revoked_at AS revokedAt
           FROM api_keys WHERE channel_id = ? ORDER BY created_at`,
        )
        .bind(channelId),
      apiKeySchema,
    );
  }

  async countActive(channelId: string): Promise<number> {
    const row = await queryFirst(
      this.db
        .prepare(
          'SELECT COUNT(*) AS total FROM api_keys WHERE channel_id = ? AND revoked_at IS NULL',
        )
        .bind(channelId),
      countSchema,
    );
    return row?.total ?? 0;
  }

  async revoke(id: string, now: number): Promise<string | null> {
    const row = await queryFirst(
      this.db
        .prepare(
          `UPDATE api_keys SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL
           RETURNING channel_id AS channelId`,
        )
        .bind(now, id),
      revokedKeySchema,
    );
    return row?.channelId ?? null;
  }

  findActiveByHash(keyHash: string): Promise<AuthenticatedKey | null> {
    return queryFirst(
      this.db
        .prepare(
          `SELECT k.id AS keyId, k.channel_id AS channelId, c.name AS channelName,
             c.push_enabled AS pushEnabled
           FROM api_keys k JOIN channels c ON c.id = k.channel_id
           WHERE k.key_hash = ? AND k.revoked_at IS NULL`,
        )
        .bind(keyHash),
      authenticatedKeySchema,
    );
  }
}
