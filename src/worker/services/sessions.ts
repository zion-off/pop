import { MS_PER_DAY } from '../../shared/limits.ts';
import { randomToken, sha256Hex } from '../crypto.ts';
import type { SessionRepository } from '../repositories/sessions.ts';

const SESSION_TTL_MS = 30 * MS_PER_DAY;
const TOKEN_BYTES = 32;

export type IssuedSession = {
  token: string;
  maxAgeSeconds: number;
};

export class SessionService {
  private readonly sessions: SessionRepository;

  constructor(sessions: SessionRepository) {
    this.sessions = sessions;
  }

  async create(): Promise<IssuedSession> {
    const token = randomToken(TOKEN_BYTES);
    await this.sessions.insert(await sha256Hex(token), Date.now() + SESSION_TTL_MS);
    return { token, maxAgeSeconds: SESSION_TTL_MS / 1000 };
  }

  async isValid(token: string | undefined): Promise<boolean> {
    if (token === undefined) return false;
    return this.sessions.isValid(await sha256Hex(token), Date.now());
  }

  async revoke(token: string): Promise<void> {
    await this.sessions.delete(await sha256Hex(token));
  }
}
