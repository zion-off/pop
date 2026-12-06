import { Hono } from 'hono';
import type { AppEnv } from '../env.ts';
import { stringIdParamSchema, validate } from '../validate.ts';

export const passkeyRoutes = new Hono<AppEnv>();

passkeyRoutes.get('/', async (c) => {
  return c.json({ passkeys: await c.var.container.auth.listPasskeys() });
});

passkeyRoutes.delete('/:id', validate('param', stringIdParamSchema), async (c) => {
  await c.var.container.auth.removePasskey(c.req.valid('param').id);
  return c.json({ ok: true as const });
});
