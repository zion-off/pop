import { Hono } from 'hono';
import {
  createChannelBodySchema,
  updateChannelBodySchema,
} from '../../../shared/schemas.ts';
import type { AppEnv } from '../env.ts';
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
    const { name, retentionDays } = c.req.valid('json');
    return c.json(
      { channel: await c.var.container.channels.update(c.req.valid('param').id, name, retentionDays) },
    );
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

export const keyRoutes = new Hono<AppEnv>();

keyRoutes.delete('/:id', validate('param', stringIdParamSchema), async (c) => {
  await c.var.container.apiKeys.revoke(c.req.valid('param').id);
  return c.json({ ok: true as const });
});
