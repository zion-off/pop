import { Hono } from 'hono';
import {
  loginVerifyBodySchema,
  registerOptionsBodySchema,
  registerVerifyBodySchema,
} from '../../../shared/webauthn.ts';
import { endSessionCookie, readSessionToken, startSessionCookie } from '../cookies.ts';
import type { AppEnv } from '../env.ts';
import { limitByIp } from '../middleware.ts';
import { validate } from '../validate.ts';

export const authRoutes = new Hono<AppEnv>();

authRoutes.get('/state', async (c) => {
  return c.json(await c.var.container.auth.state(readSessionToken(c)));
});

authRoutes.use(limitByIp((bindings) => bindings.RL_AUTH, 'auth'));

authRoutes.post('/register/options', validate('json', registerOptionsBodySchema), async (c) => {
  const { auth, sessions } = c.var.container;
  const authenticated = await sessions.isValid(readSessionToken(c));
  return c.json(await auth.beginRegistration(c.req.valid('json').setupToken, authenticated));
});

authRoutes.post('/register/verify', validate('json', registerVerifyBodySchema), async (c) => {
  const { auth, sessions } = c.var.container;
  const { challengeId, response } = c.req.valid('json');
  const authenticated = await sessions.isValid(readSessionToken(c));
  const outcome = await auth.finishRegistration(challengeId, response, authenticated);
  if (outcome.kind === 'setup') startSessionCookie(c, outcome.session);
  return c.json({ ok: true as const });
});

authRoutes.post('/login/options', async (c) => {
  return c.json(await c.var.container.auth.beginLogin());
});

authRoutes.post('/login/verify', validate('json', loginVerifyBodySchema), async (c) => {
  const { challengeId, response } = c.req.valid('json');
  startSessionCookie(c, await c.var.container.auth.finishLogin(challengeId, response));
  return c.json({ ok: true as const });
});

authRoutes.post('/logout', async (c) => {
  await c.var.container.auth.logout(readSessionToken(c));
  endSessionCookie(c);
  return c.json({ ok: true as const });
});
