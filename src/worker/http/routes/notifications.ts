import { Hono } from 'hono';
import { z } from 'zod';
import { answerBodySchema } from '../../../shared/schemas.ts';
import type { AppEnv } from '../env.ts';
import { limitMessageBody } from '../middleware.ts';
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

// An ask comes with its answer, so its card can show it.
notificationRoutes.get('/:id', validate('param', idParamSchema), async (c) => {
  const { notifications, asks } = c.var.container;
  const notification = await notifications.get(c.req.valid('param').id);
  return c.json({ notification, answer: await asks.answerTo(notification) });
});

notificationRoutes.post(
  '/:id/answer',
  limitMessageBody,
  validate('param', idParamSchema),
  validate('json', answerBodySchema),
  async (c) => {
    const answer = await c.var.container.asks.answer(c.req.valid('param').id, c.req.valid('json'));
    return c.json({ answer }, 201);
  },
);

notificationRoutes.delete('/:id', validate('param', idParamSchema), async (c) => {
  await c.var.container.notifications.remove(c.req.valid('param').id);
  return c.json({ ok: true as const });
});
