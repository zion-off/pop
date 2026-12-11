import { z } from 'zod';
import { LIMITS } from './limits.ts';

const timestampSchema = z.number().int().nonnegative();

export const retentionDaysSchema = z.number().int().min(1).max(LIMITS.maxRetentionDays);
export const channelNameSchema = z.string().trim().min(1).max(LIMITS.channelName);

// A link a notification carries. Checked wherever one is read as well as when it is sent, since
// it ends up in an href and in the service worker's openWindow, where only http(s) is safe.
export const linkUrlSchema = z.url({ protocol: /^https?$/ });

export const apiKeySchema = z.object({
  id: z.string(),
  hint: z.string(),
  createdAt: timestampSchema,
  revokedAt: timestampSchema.nullable(),
});
export type ApiKey = z.infer<typeof apiKeySchema>;

export const channelRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  retentionDays: retentionDaysSchema.nullable(),
  pushEnabled: z.boolean(),
  createdAt: timestampSchema,
  notificationCount: z.number().int().nonnegative(),
});

export const channelSchema = channelRowSchema.extend({ keys: z.array(apiKeySchema) });
export type Channel = z.infer<typeof channelSchema>;

export const channelsResponseSchema = z.object({ channels: z.array(channelSchema) });

export const newKeySchema = z.object({ id: z.string(), key: z.string() });
export const createChannelResponseSchema = z.object({
  channel: channelSchema,
  key: newKeySchema,
});
export const createKeyResponseSchema = z.object({ key: newKeySchema });

export const storedNotificationSchema = z.object({
  id: z.number().int(),
  channelId: z.string(),
  channelName: z.string(),
  title: z.string(),
  message: z.string(),
  url: linkUrlSchema.nullable(),
  createdAt: timestampSchema,
});
export type StoredNotification = z.infer<typeof storedNotificationSchema>;

export const notificationResponseSchema = z.object({ notification: storedNotificationSchema });

export const notificationPageSchema = z.object({
  items: z.array(storedNotificationSchema),
  nextBefore: z.number().int().nullable(),
});
export type NotificationPage = z.infer<typeof notificationPageSchema>;

export const messageQuerySchema = z
  .object({
    before: z.coerce.number().int().positive().optional(),
    after: z.coerce.number().int().nonnegative().optional(),
    limit: z.coerce.number().int().min(1).max(LIMITS.maxMessagePage).default(LIMITS.pageSize),
  })
  .refine((query) => query.before === undefined || query.after === undefined, {
    message: 'before and after cannot be combined',
  });
export type MessageQuery = z.infer<typeof messageQuerySchema>;

export const messagePageSchema = z.object({
  items: z.array(storedNotificationSchema),
  next: z.number().int().nullable(),
});
export type MessagePage = z.infer<typeof messagePageSchema>;

export const passkeySchema = z.object({
  id: z.string(),
  createdAt: timestampSchema,
});
export type Passkey = z.infer<typeof passkeySchema>;
export const passkeysResponseSchema = z.object({ passkeys: z.array(passkeySchema) });

export const appStateSchema = z.object({
  registered: z.boolean(),
  authenticated: z.boolean(),
});
export type AppState = z.infer<typeof appStateSchema>;

export const appConfigSchema = z.object({
  vapidPublicKey: z.string(),
  defaultRetentionDays: retentionDaysSchema,
});
export type AppConfig = z.infer<typeof appConfigSchema>;

export const okSchema = z.object({ ok: z.literal(true) });
export const errorSchema = z.object({ error: z.string() });

export const sendResponseSchema = z.object({
  id: z.number().int(),
  delivered: z.number().int().nonnegative(),
});

export const testPushResponseSchema = sendResponseSchema.pick({ delivered: true });

export const pushSubscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
});
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;

export const createChannelBodySchema = z.object({
  name: channelNameSchema,
  retentionDays: retentionDaysSchema.nullable().default(null),
});

export const updateChannelBodySchema = z
  .object({
    name: channelNameSchema.optional(),
    retentionDays: retentionDaysSchema.nullable().optional(),
    pushEnabled: z.boolean().optional(),
  })
  .refine(
    (body) =>
      body.name !== undefined || body.retentionDays !== undefined || body.pushEnabled !== undefined,
    { message: 'Nothing to update' },
  );
export type UpdateChannelBody = z.infer<typeof updateChannelBodySchema>;

export const updateSettingsBodySchema = z.object({ defaultRetentionDays: retentionDaysSchema });

export const sendBodySchema = z.object({
  title: z.string().trim().min(1).max(LIMITS.title).optional(),
  message: z.string().trim().min(1).max(LIMITS.message),
  url: linkUrlSchema.max(LIMITS.url).optional(),
});
export type SendBody = z.infer<typeof sendBodySchema>;

export const pushEndpointBodySchema = z.object({ endpoint: z.string().min(1) });
