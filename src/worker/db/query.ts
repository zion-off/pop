import { z } from 'zod';

export async function queryAll<S extends z.ZodType>(
  statement: D1PreparedStatement,
  schema: S,
): Promise<z.output<S>[]> {
  const { results } = await statement.all();
  return z.array(schema).parse(results);
}

export async function queryFirst<S extends z.ZodType>(
  statement: D1PreparedStatement,
  schema: S,
): Promise<z.output<S> | null> {
  const row = await statement.first();
  return row === null ? null : schema.parse(row);
}

export async function execute(statement: D1PreparedStatement): Promise<number> {
  const result = await statement.run();
  return result.meta.changes;
}
