import { z } from 'zod';
import { execute, queryFirst } from '../db/query.ts';

const existsSchema = z.object({ found: z.literal(1) });

export class SessionRepository {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  async insert(id: string, expiresAt: number): Promise<void> {
    await execute(
      this.db.prepare('INSERT INTO sessions (id, expires_at) VALUES (?, ?)').bind(id, expiresAt),
    );
  }

  async isValid(id: string, now: number): Promise<boolean> {
    const row = await queryFirst(
      this.db
        .prepare('SELECT 1 AS found FROM sessions WHERE id = ? AND expires_at > ?')
        .bind(id, now),
      existsSchema,
    );
    return row !== null;
  }

  async delete(id: string): Promise<void> {
    await execute(this.db.prepare('DELETE FROM sessions WHERE id = ?').bind(id));
  }

  async deleteExpired(now: number): Promise<void> {
    await execute(this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now));
  }
}
