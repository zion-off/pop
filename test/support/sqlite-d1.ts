import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

// Just enough of D1 over an in-memory SQLite database to run the repositories' real SQL. Foreign
// keys are on, as they are on D1, and a batch is one transaction.
export function sqliteD1(): D1Database {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');

  const prepare = (sql: string, params: SQLInputValue[] = []) => ({
    bind: (...values: SQLInputValue[]) => prepare(sql, values),
    first: async () => db.prepare(sql).get(...params) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...params) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...params).changes) } }),
  });

  const batch = async (statements: ReturnType<typeof prepare>[]) => {
    db.exec('BEGIN');
    try {
      const results = [];
      for (const statement of statements) results.push(await statement.all());
      db.exec('COMMIT');
      return results;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };

  return { prepare, batch } as unknown as D1Database;
}
