import { z } from 'zod';
import { queryAll } from './query.ts';

type Migration = {
  id: number;
  statements: readonly string[];
};

// Two isolates can start at the same time, so statements are idempotent where
// SQLite allows it. ADD COLUMN is not, and applyPending covers that case.
const MIGRATIONS: readonly Migration[] = [
  {
    id: 1,
    statements: [
      `CREATE TABLE IF NOT EXISTS credentials (
        id TEXT PRIMARY KEY,
        public_key TEXT NOT NULL,
        counter INTEGER NOT NULL,
        transports TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS challenges (
        id TEXT PRIMARY KEY,
        challenge TEXT NOT NULL,
        kind TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        expires_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS push_subscriptions (
        endpoint TEXT PRIMARY KEY,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS channels (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        retention_days INTEGER,
        created_at INTEGER NOT NULL
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS channels_name ON channels (name COLLATE NOCASE)`,
      `CREATE TABLE IF NOT EXISTS api_keys (
        id TEXT PRIMARY KEY,
        channel_id TEXT NOT NULL REFERENCES channels (id) ON DELETE CASCADE,
        key_hash TEXT NOT NULL UNIQUE,
        hint TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        revoked_at INTEGER
      )`,
      `CREATE INDEX IF NOT EXISTS api_keys_channel ON api_keys (channel_id)`,
      `CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        channel_id TEXT NOT NULL REFERENCES channels (id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS notifications_channel ON notifications (channel_id, id)`,
      `CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )`,
    ],
  },
  {
    id: 2,
    statements: ['ALTER TABLE channels ADD COLUMN push_enabled INTEGER NOT NULL DEFAULT 1'],
  },
  {
    id: 3,
    statements: ['ALTER TABLE notifications ADD COLUMN url TEXT'],
  },
  {
    id: 4,
    statements: [
      'ALTER TABLE notifications ADD COLUMN reply_to INTEGER REFERENCES notifications (id) ON DELETE SET NULL',
      'ALTER TABLE notifications ADD COLUMN action TEXT CHECK (action IS NULL OR json_valid(action))',
      // Deleting a message looks up its replies, which would otherwise scan the table.
      'CREATE INDEX IF NOT EXISTS notifications_reply_to ON notifications (reply_to)',
      `CREATE UNIQUE INDEX IF NOT EXISTS notifications_answer ON notifications (reply_to)
        WHERE action ->> '$.type' = 'answer'`,
    ],
  },
  {
    id: 5,
    statements: [
      'CREATE INDEX IF NOT EXISTS notifications_channel_created ON notifications (channel_id, created_at)',
    ],
  },
];

const appliedSchema = z.object({ id: z.number().int() });

async function appliedIds(db: D1Database): Promise<Set<number>> {
  const rows = await queryAll(db.prepare('SELECT id FROM migrations'), appliedSchema);
  return new Set(rows.map((row) => row.id));
}

async function applyPending(db: D1Database): Promise<void> {
  await db.prepare('CREATE TABLE IF NOT EXISTS migrations (id INTEGER PRIMARY KEY)').run();
  const applied = await appliedIds(db);
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.id)) continue;
    try {
      await db.batch([
        ...migration.statements.map((sql) => db.prepare(sql)),
        db.prepare('INSERT OR IGNORE INTO migrations (id) VALUES (?)').bind(migration.id),
      ]);
      console.log('migration applied', { id: migration.id });
    } catch (error) {
      if (!(await appliedIds(db)).has(migration.id)) throw error;
      console.log('migration applied by another isolate', { id: migration.id });
    }
  }
}

let pending: Promise<void> | undefined;

// Schema changes ship with the Worker, because Terraform does not run D1
// migrations. The work runs once per isolate and is retried after a failure.
export function ensureSchema(db: D1Database): Promise<void> {
  pending ??= applyPending(db).catch((error: Error) => {
    pending = undefined;
    throw error;
  });
  return pending;
}
