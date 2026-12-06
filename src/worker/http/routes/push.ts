import { Hono } from 'hono';
import { pushEndpointBodySchema, pushSubscriptionSchema } from '../../../shared/schemas.ts';
import type { AppEnv } from '../env.ts';
import { validate } from '../validate.ts';

export const pushRoutes = new Hono<AppEnv>();

pushRoutes.post('/subscribe', validate('json', pushSubscriptionSchema), async (c) => {
  const { endpoint, keys } = c.req.valid('json');
  await c.var.container.subscriptions.upsert(
    { endpoint, p256dh: keys.p256dh, auth: keys.auth },
    Date.now(),
  );
  return c.json({ ok: true as const });
});

pushRoutes.post('/unsubscribe', validate('json', pushEndpointBodySchema), async (c) => {
  await c.var.container.subscriptions.delete(c.req.valid('json').endpoint);
  return c.json({ ok: true as const });
});

pushRoutes.post('/test', async (c) => {
  const delivered = await c.var.container.pushSender.send({
    title: 'pop',
    message: 'Test notification',
    channel: 'pop',
  });
  return c.json({ delivered });
});
