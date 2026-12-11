import { Hono } from 'hono';
import { PUSH_ENDPOINT_HEADER } from '../../../shared/push.ts';
import {
  createChannelBodySchema,
  sendBodySchema,
  updateChannelBodySchema,
} from '../../../shared/schemas.ts';
import type { AppEnv } from '../env.ts';
import { limitMessageBody } from '../middleware.ts';
import { stringIdParamSchema, validate } from '../validate.ts';

export const channelRoutes = new Hono<AppEnv>();

channelRoutes.get('/', async (c) => {
  return c.json({ channels: await c.var.container.channels.list() });
});

channelRoutes.post('/', validate('json', createChannelBodySchema), async (c) => {
  const { name, retentionDays } = c.req.valid('json');
  return c.json(await c.var.container.channels.create(name, retentionDays), 201);
});

channelRoutes.patch(
  '/:id',
  validate('param', stringIdParamSchema),
  validate('json', updateChannelBodySchema),
  async (c) => {
    return c.json({
      channel: await c.var.container.channels.update(c.req.valid('param').id, c.req.valid('json')),
    });
  },
);

channelRoutes.delete('/:id', validate('param', stringIdParamSchema), async (c) => {
  await c.var.container.channels.remove(c.req.valid('param').id);
  return c.json({ ok: true as const });
});

channelRoutes.post('/:id/keys', validate('param', stringIdParamSchema), async (c) => {
  return c.json({ key: await c.var.container.channels.createKey(c.req.valid('param').id) }, 201);
});

channelRoutes.delete('/:id/notifications', validate('param', stringIdParamSchema), async (c) => {
  await c.var.container.notifications.clearChannel(c.req.valid('param').id);
  return c.json({ ok: true as const });
});

// Sends a message as the signed-in user. Web Push reaches every device but the sender's.
channelRoutes.post(
  '/:id/messages',
  limitMessageBody,
  validate('param', stringIdParamSchema),
  validate('json', sendBodySchema),
  async (c) => {
    const { title, message, url } = c.req.valid('json');
    return c.json(
      await c.var.container.notifications.sendFromApp(
        c.req.valid('param').id,
        { title, message, url },
        c.req.header(PUSH_ENDPOINT_HEADER),
      ),
      201,
    );
  },
);

export const keyRoutes = new Hono<AppEnv>();

keyRoutes.delete('/:id', validate('param', stringIdParamSchema), async (c) => {
  await c.var.container.apiKeys.revoke(c.req.valid('param').id);
  return c.json({ ok: true as const });
});
