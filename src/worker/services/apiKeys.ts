import { LIMITS } from '../../shared/limits.ts';
import type { ApiKey } from '../../shared/schemas.ts';
import { randomToken, sha256Hex } from '../crypto.ts';
import { HttpError } from '../errors.ts';
import type { ApiKeyRepository, AuthenticatedKey } from '../repositories/apiKeys.ts';

const KEY_PREFIX = 'pop_';
const KEY_BYTES = 32;
const HINT_LENGTH = 4;
const BEARER_PATTERN = /^Bearer (\S+)$/;

export type IssuedKey = { id: string; key: string };

export class ApiKeyService {
  private readonly keys: ApiKeyRepository;

  constructor(keys: ApiKeyRepository) {
    this.keys = keys;
  }

  async issue(channelId: string): Promise<IssuedKey> {
    if ((await this.keys.countActive(channelId)) >= LIMITS.maxActiveKeysPerChannel) {
      throw new HttpError(409, `At most ${LIMITS.maxActiveKeysPerChannel} active keys per channel`);
    }
    const key = `${KEY_PREFIX}${randomToken(KEY_BYTES)}`;
    const id = crypto.randomUUID();
    await this.keys.insert({
      id,
      channelId,
      keyHash: await sha256Hex(key),
      hint: key.slice(-HINT_LENGTH),
      createdAt: Date.now(),
    });
    return { id, key };
  }

  async revoke(id: string): Promise<void> {
    if (!(await this.keys.revoke(id, Date.now()))) throw new HttpError(404, 'Active key not found');
  }

  async authenticate(authorization: string | undefined): Promise<AuthenticatedKey | null> {
    const token = authorization === undefined ? undefined : BEARER_PATTERN.exec(authorization)?.[1];
    if (token === undefined) return null;
    return this.keys.findActiveByHash(await sha256Hex(token));
  }

  async groupedByChannel(): Promise<Map<string, ApiKey[]>> {
    const grouped = new Map<string, ApiKey[]>();
    for (const { channelId, ...key } of await this.keys.list()) {
      grouped.set(channelId, [...(grouped.get(channelId) ?? []), key]);
    }
    return grouped;
  }
}
