import { Hono } from 'hono';
import { ensureSchema } from './db/migrations.ts';
import { createRetentionService } from './container.ts';
import type { Bindings } from './env.ts';
import { HttpError } from './errors.ts';
import type { AppEnv } from './http/env.ts';
import { requireSameOrigin, requireSession, withContainer } from './http/middleware.ts';
import { authRoutes } from './http/routes/auth.ts';
import { channelRoutes, keyRoutes } from './http/routes/channels.ts';
import { messageRoutes } from './http/routes/messages.ts';
import { notificationRoutes } from './http/routes/notifications.ts';
import { passkeyRoutes } from './http/routes/passkeys.ts';
import { pushRoutes } from './http/routes/push.ts';
import { sendRoutes } from './http/routes/send.ts';
import { settingsRoutes } from './http/routes/settings.ts';

const app = new Hono<AppEnv>();

app.use('/api/*', withContainer);

// The send and messages endpoints authenticate with an API key, not the session
// cookie, so they sit before the same-origin check.
app.route('/api/send', sendRoutes);
app.route('/api/messages', messageRoutes);

app.use('/api/*', requireSameOrigin);
app.route('/api/auth', authRoutes);

app.use('/api/*', requireSession);
app.route('/api/passkeys', passkeyRoutes);
app.route('/api/channels', channelRoutes);
app.route('/api/keys', keyRoutes);
app.route('/api/notifications', notificationRoutes);
app.route('/api/push', pushRoutes);
app.route('/api', settingsRoutes);

app.notFound((c) => c.json({ error: 'Not found' }, 404));

app.onError((error, c) => {
  if (error instanceof HttpError) return c.json({ error: error.message }, error.status);
  console.error('unhandled error', error.message);
  return c.json({ error: 'Internal error' }, 500);
});

export { ChannelHub } from './hub/channelHub.ts';

export default {
  fetch: app.fetch,

  async scheduled(_controller: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    ctx.waitUntil(
      ensureSchema(env.DB)
        .then(() => createRetentionService(env.DB).purgeExpired(Date.now()))
        .catch((error: Error) => {
          console.error('retention purge failed', error.message);
          throw error;
        }),
    );
  },
} satisfies ExportedHandler<Bindings>;
