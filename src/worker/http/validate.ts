import { zValidator } from '@hono/zod-validator';
import type { ValidationTargets } from 'hono';
import { z } from 'zod';

// Reports validation failures in the same { error } shape as every other error.
export function validate<Target extends keyof ValidationTargets, Schema extends z.ZodType>(
  target: Target,
  schema: Schema,
) {
  return zValidator(target, schema, (result, c) => {
    if (!result.success) {
      return c.json({ error: result.error.issues.map((issue) => issue.message).join(', ') }, 400);
    }
  });
}

export const stringIdParamSchema = z.object({ id: z.string().min(1) });
