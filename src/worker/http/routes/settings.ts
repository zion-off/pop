import { Hono } from 'hono';
import { updateSettingsBodySchema } from '../../../shared/schemas.ts';
import type { AppEnv } from '../env.ts';
import { validate } from '../validate.ts';

export const settingsRoutes = new Hono<AppEnv>();

settingsRoutes.get('/config', async (c) => {
  const { config, settings } = c.var.container;
  return c.json({
    vapidPublicKey: config.VAPID_PUBLIC_KEY,
    defaultRetentionDays: await settings.getDefaultRetentionDays(),
  });
});

settingsRoutes.put('/settings', validate('json', updateSettingsBodySchema), async (c) => {
  await c.var.container.settings.setDefaultRetentionDays(c.req.valid('json').defaultRetentionDays);
  return c.json({ ok: true as const });
});
