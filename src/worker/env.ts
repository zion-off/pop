import { z } from 'zod';
import type { ChannelHub } from './hub/channelHub.ts';

export const configSchema = z.object({
  SETUP_TOKEN: z.string().default(''),
  VAPID_PUBLIC_KEY: z.string().min(1),
  VAPID_PRIVATE_KEY: z.string().min(1),
  VAPID_SUBJECT: z.string().min(1).optional(),
  RP_ID: z.string().min(1).optional(),
  RP_NAME: z.string().min(1),
  ORIGIN: z.url().optional(),
});
export type Config = Required<z.output<typeof configSchema>>;

const LOCAL_VAPID_SUBJECT = 'mailto:dev@localhost.invalid';

export function resolveConfig(env: z.input<typeof configSchema>, requestUrl: string): Config {
  const configured = configSchema.parse(env);
  const origin = new URL(configured.ORIGIN ?? requestUrl).origin;
  return {
    ...configured,
    ORIGIN: origin,
    RP_ID: configured.RP_ID ?? new URL(origin).hostname,
    VAPID_SUBJECT:
      configured.VAPID_SUBJECT ?? (origin.startsWith('https://') ? origin : LOCAL_VAPID_SUBJECT),
  };
}

export type Bindings = z.input<typeof configSchema> & {
  DB: D1Database;
  HUB: DurableObjectNamespace<ChannelHub>;
  RL_SEND: RateLimit;
  RL_AUTH: RateLimit;
  RL_READ: RateLimit;
};
