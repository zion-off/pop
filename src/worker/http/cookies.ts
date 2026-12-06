import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { IssuedSession } from '../services/sessions.ts';
import type { AppEnv } from './env.ts';

const SESSION_COOKIE = 'pop_session';

export function readSessionToken(c: Context<AppEnv>): string | undefined {
  return getCookie(c, SESSION_COOKIE);
}

export function startSessionCookie(c: Context<AppEnv>, session: IssuedSession): void {
  setCookie(c, SESSION_COOKIE, session.token, {
    httpOnly: true,
    secure: c.var.container.config.ORIGIN.startsWith('https://'),
    sameSite: 'Strict',
    path: '/',
    maxAge: session.maxAgeSeconds,
  });
}

export function endSessionCookie(c: Context<AppEnv>): void {
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}
