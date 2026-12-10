import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env.ts';
import { validate } from '../validate.ts';

const listQuerySchema = z.object({
  channel: z.string().min(1).optional(),
  before: z.coerce.number().int().positive().optional(),
});

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

export const notificationRoutes = new Hono<AppEnv>();

notificationRoutes.get('/', validate('query', listQuerySchema), async (c) => {
  const { channel, before } = c.req.valid('query');
  return c.json(await c.var.container.notifications.page(channel ?? null, before ?? null));
});

notificationRoutes.get('/:id', validate('param', idParamSchema), async (c) => {
  const notification = await c.var.container.notifications.get(c.req.valid('param').id);
  return c.json({ notification });
});

notificationRoutes.delete('/:id', validate('param', idParamSchema), async (c) => {
  await c.var.container.notifications.remove(c.req.valid('param').id);
  return c.json({ ok: true as const });
});
