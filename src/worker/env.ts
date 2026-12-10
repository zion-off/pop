import { z } from 'zod';
import type { ChannelHub } from './hub/channelHub.ts';

export const configSchema = z.object({
  SETUP_TOKEN: z.string().default(''),
  VAPID_PUBLIC_KEY: z.string().min(1),
  VAPID_PRIVATE_KEY: z.string().min(1),
  VAPID_SUBJECT: z.string().min(1),
  RP_ID: z.string().min(1),
  RP_NAME: z.string().min(1),
  ORIGIN: z.url(),
});
export type Config = z.infer<typeof configSchema>;

export type Bindings = z.input<typeof configSchema> & {
  DB: D1Database;
  HUB: DurableObjectNamespace<ChannelHub>;
  RL_SEND: RateLimit;
  RL_AUTH: RateLimit;
  RL_READ: RateLimit;
};
