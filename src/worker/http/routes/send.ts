import { Hono } from 'hono';
import { sendBodySchema } from '../../../shared/schemas.ts';
import type { SendEnv } from '../env.ts';
import { limitMessageBody, limitPerKey, requireApiKey } from '../middleware.ts';
import { validate } from '../validate.ts';

export const sendRoutes = new Hono<SendEnv>();

sendRoutes.post(
  '/',
  requireApiKey,
  limitPerKey((env) => env.RL_SEND),
  limitMessageBody,
  validate('json', sendBodySchema),
  async (c) => {
    const { title, message, url } = c.req.valid('json');
    const result = await c.var.container.notifications.send(c.var.apiKey, { title, message, url });
    return c.json(result, 201);
  },
);
