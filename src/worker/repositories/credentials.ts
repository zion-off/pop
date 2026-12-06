import { z } from 'zod';
import { transportSchema } from '../../shared/webauthn.ts';
import { execute, queryAll, queryFirst } from '../db/query.ts';

type Transport = z.infer<typeof transportSchema>;

export type StoredCredential = {
  id: string;
  publicKey: string;
  counter: number;
  transports: Transport[];
  createdAt: number;
};

function decodeTransports(value: string): Transport[] {
  return value.split(',').flatMap((part) => {
    const parsed = transportSchema.safeParse(part);
    return parsed.success ? [parsed.data] : [];
  });
}

const credentialRowSchema = z.object({
  id: z.string(),
  publicKey: z.string(),
  counter: z.number().int(),
  transports: z.string().transform(decodeTransports),
  createdAt: z.number().int(),
});

const countSchema = z.object({ total: z.number().int() });

const COLUMNS = 'id, public_key AS publicKey, counter, transports, created_at AS createdAt';

export class CredentialRepository {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  async count(): Promise<number> {
    const row = await queryFirst(
      this.db.prepare('SELECT COUNT(*) AS total FROM credentials'),
      countSchema,
    );
    return row?.total ?? 0;
  }

  list(): Promise<StoredCredential[]> {
    return queryAll(
      this.db.prepare(`SELECT ${COLUMNS} FROM credentials ORDER BY created_at`),
      credentialRowSchema,
    );
  }

  find(id: string): Promise<StoredCredential | null> {
    return queryFirst(
      this.db.prepare(`SELECT ${COLUMNS} FROM credentials WHERE id = ?`).bind(id),
      credentialRowSchema,
    );
  }

  async insert(credential: StoredCredential): Promise<void> {
    await execute(this.insertStatement(credential, ''));
  }

  // Inserts only while the table is empty, so two concurrent setups cannot
  // both register a passkey.
  async insertIfEmpty(credential: StoredCredential): Promise<boolean> {
    const changes = await execute(
      this.insertStatement(credential, 'WHERE NOT EXISTS (SELECT 1 FROM credentials)'),
    );
    return changes === 1;
  }

  async updateCounter(id: string, counter: number): Promise<void> {
    await execute(this.db.prepare('UPDATE credentials SET counter = ? WHERE id = ?').bind(counter, id));
  }

  // The last passkey is never deleted, which would lock the owner out.
  async deleteUnlessLast(id: string): Promise<boolean> {
    const changes = await execute(
      this.db
        .prepare('DELETE FROM credentials WHERE id = ? AND (SELECT COUNT(*) FROM credentials) > 1')
        .bind(id),
    );
    return changes === 1;
  }

  private insertStatement(credential: StoredCredential, condition: string): D1PreparedStatement {
    return this.db
      .prepare(
        `INSERT INTO credentials (id, public_key, counter, transports, created_at)
         SELECT ?, ?, ?, ?, ? ${condition}`,
      )
      .bind(
        credential.id,
        credential.publicKey,
        credential.counter,
        credential.transports.join(','),
        credential.createdAt,
      );
  }
}
