import type { Context, MiddlewareHandler } from 'hono';
import { createMiddleware } from 'hono/factory';
import { ensureSchema } from '../db/migrations.ts';
import { createContainer } from '../container.ts';
import type { Bindings } from '../env.ts';
import { HttpError } from '../errors.ts';
import { readSessionToken } from './cookies.ts';
import type { AppEnv, SendEnv } from './env.ts';

const SAFE_METHODS: readonly string[] = ['GET', 'HEAD', 'OPTIONS'];

export const withContainer = createMiddleware<AppEnv>(async (c, next) => {
  await ensureSchema(c.env.DB);
  c.set('container', createContainer(c.env, c.req.url));
  await next();
});

// Cookies are SameSite=Strict already. Requiring the exact origin on writes
// closes the remaining cross-site paths.
export const requireSameOrigin = createMiddleware<AppEnv>(async (c, next) => {
  if (
    !SAFE_METHODS.includes(c.req.method) &&
    c.req.header('Origin') !== c.var.container.config.ORIGIN
  ) {
    throw new HttpError(403, 'Cross-origin request blocked');
  }
  await next();
});

export const requireSession = createMiddleware<AppEnv>(async (c, next) => {
  if (!(await c.var.container.sessions.isValid(readSessionToken(c)))) {
    throw new HttpError(401, 'Sign in required');
  }
  await next();
});

type LimiterSelector = (bindings: Bindings) => RateLimit;

function clientIp(c: Context): string {
  return c.req.header('CF-Connecting-IP') ?? 'local';
}

export async function enforceLimit(limiter: RateLimit, key: string): Promise<void> {
  const { success } = await limiter.limit({ key });
  if (!success) throw new HttpError(429, 'Too many requests');
}

export function limitByIp(select: LimiterSelector, scope: string): MiddlewareHandler<AppEnv> {
  return createMiddleware<AppEnv>(async (c, next) => {
    await enforceLimit(select(c.env), `${scope}:${clientIp(c)}`);
    await next();
  });
}

export const requireApiKey = createMiddleware<SendEnv>(async (c, next) => {
  const apiKey = await c.var.container.apiKeys.authenticate(c.req.header('Authorization'));
  if (apiKey === null) {
    // Failed attempts count against the caller's address, which blunts guessing.
    await enforceLimit(c.env.RL_AUTH, `apiKey:${clientIp(c)}`);
    throw new HttpError(401, 'Invalid API key');
  }
  c.set('apiKey', apiKey);
  await next();
});

export function limitPerKey(select: LimiterSelector): MiddlewareHandler<SendEnv> {
  return createMiddleware<SendEnv>(async (c, next) => {
    await enforceLimit(select(c.env), c.var.apiKey.keyId);
    await next();
  });
}
