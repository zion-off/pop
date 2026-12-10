import { Hono } from 'hono';
import { messageQuerySchema } from '../../../shared/schemas.ts';
import { HttpError } from '../../errors.ts';
import { isWebSocketUpgrade } from '../../hub/protocol.ts';
import type { SendEnv } from '../env.ts';
import { limitPerKey, requireApiKey } from '../middleware.ts';
import { validate } from '../validate.ts';

export const messageRoutes = new Hono<SendEnv>();

messageRoutes.get(
  '/',
  requireApiKey,
  limitPerKey((env) => env.RL_READ),
  validate('query', messageQuerySchema),
  async (c) =>
    c.json(await c.var.container.notifications.messages(c.var.apiKey, c.req.valid('query'))),
);

messageRoutes.get(
  '/stream',
  requireApiKey,
  limitPerKey((env) => env.RL_READ),
  (c) => {
    if (!isWebSocketUpgrade(c.req.raw.headers)) {
      throw new HttpError(426, 'Expected a WebSocket upgrade');
    }
    return c.var.container.listeners.connect(c.var.apiKey, c.req.raw);
  },
);
