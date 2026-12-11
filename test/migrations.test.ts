import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

type Row = { id: number };

function fakeDb(options: { batchFails: boolean; appliedAfterFailure: Row[] }) {
  let failed = false;
  const prepared = (sql: string) => ({
    sql,
    bind() {
      return this;
    },
    async run() {
      return {};
    },
    async all() {
      const results = failed ? options.appliedAfterFailure : [{ id: 1 }];
      return { results: sql.startsWith('SELECT id FROM migrations') ? results : [] };
    },
  });
  const batches: string[][] = [];
  const db = {
    prepare: prepared,
    async batch(statements: { sql: string }[]) {
      batches.push(statements.map((statement) => statement.sql));
      if (options.batchFails) {
        failed = true;
        throw new Error('duplicate column name: push_enabled');
      }
      return [];
    },
  };
  return { db: db as never, batches };
}

async function freshModule() {
  return import(`../src/worker/db/migrations.ts?fresh=${Math.random()}`) as Promise<
    typeof import('../src/worker/db/migrations.ts')
  >;
}

describe('ensureSchema', () => {
  it('applies only the migrations that are missing', async () => {
    const { db, batches } = fakeDb({ batchFails: false, appliedAfterFailure: [] });
    await (await freshModule()).ensureSchema(db);
    assert.equal(batches.length, 4);
    assert.match(batches[0]?.[0] ?? '', /ADD COLUMN push_enabled/);
    assert.match(batches[1]?.[0] ?? '', /ADD COLUMN url/);
    assert.match(batches[2]?.[0] ?? '', /ADD COLUMN reply_to/);
    assert.match(batches[3]?.[0] ?? '', /notifications_channel_created/);
  });

  it('accepts a migration that another isolate applied first', async () => {
    const { db } = fakeDb({
      batchFails: true,
      appliedAfterFailure: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }],
    });
    await (await freshModule()).ensureSchema(db);
  });

  it('rethrows a failure that did not apply the migration', async () => {
    const { db } = fakeDb({ batchFails: true, appliedAfterFailure: [{ id: 1 }] });
    await assert.rejects((await freshModule()).ensureSchema(db), /duplicate column/);
  });
});
