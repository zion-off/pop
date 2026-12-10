import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { sendBodySchema } from '../../../shared/schemas.ts';
import type { SendEnv } from '../env.ts';
import { limitPerKey, requireApiKey } from '../middleware.ts';
import { validate } from '../validate.ts';

const MAX_BODY_BYTES = 32 * 1024;

export const sendRoutes = new Hono<SendEnv>();

sendRoutes.post(
  '/',
  requireApiKey,
  limitPerKey((env) => env.RL_SEND),
  bodyLimit({ maxSize: MAX_BODY_BYTES, onError: (c) => c.json({ error: 'Body too large' }, 413) }),
  validate('json', sendBodySchema),
  async (c) => {
    const { title, message } = c.req.valid('json');
    const result = await c.var.container.notifications.send(c.var.apiKey, { title, message });
    return c.json(result, 201);
  },
);
