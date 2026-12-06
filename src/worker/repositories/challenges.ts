import { z } from 'zod';
import { challengeKindSchema, type ChallengeKind } from '../../shared/webauthn.ts';
import { execute, queryFirst } from '../db/query.ts';

export type StoredChallenge = {
  id: string;
  challenge: string;
  kind: ChallengeKind;
  expiresAt: number;
};

const takenSchema = z.object({ challenge: z.string(), kind: challengeKindSchema });

export class ChallengeRepository {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  async create(challenge: StoredChallenge): Promise<void> {
    await execute(
      this.db
        .prepare('INSERT INTO challenges (id, challenge, kind, expires_at) VALUES (?, ?, ?, ?)')
        .bind(challenge.id, challenge.challenge, challenge.kind, challenge.expiresAt),
    );
  }

  // A challenge is single-use: reading it deletes it.
  async take(id: string, now: number): Promise<Pick<StoredChallenge, 'challenge' | 'kind'> | null> {
    return queryFirst(
      this.db
        .prepare('DELETE FROM challenges WHERE id = ? AND expires_at > ? RETURNING challenge, kind')
        .bind(id, now),
      takenSchema,
    );
  }

  async deleteExpired(now: number): Promise<void> {
    await execute(this.db.prepare('DELETE FROM challenges WHERE expires_at <= ?').bind(now));
  }
}
