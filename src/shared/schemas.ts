import { z } from 'zod';
import { ANSWER_SEPARATOR, OPTION_SEPARATOR } from './ask.ts';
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

const askOptionSchema = z.string().trim().min(1).max(LIMITS.askOption);
const optionListSchema = z
  .array(askOptionSchema)
  .min(1)
  .max(LIMITS.askOptions)
  .refine((options) => new Set(options).size === options.length, {
    message: 'Options must be different',
  });

// What an ask offers: options to pick from, a labelled field to type in, or both. With
// `multiple`, one or more of the options can be picked; without it, exactly one.
const askCardShape = {
  options: optionListSchema.optional(),
  multiple: z.boolean().optional(),
  input: z.object({ label: z.string().trim().min(1).max(LIMITS.askLabel) }).optional(),
};
type Card = { options?: unknown; multiple?: boolean; input?: unknown };
const hasCard = (card: Card) => card.options !== undefined || card.input !== undefined;
const CARD_REQUIRED = { message: 'An ask needs options, an input, or both' };
const multipleHasOptions = (card: Card) => card.multiple !== true || card.options !== undefined;
const MULTIPLE_NEEDS_OPTIONS = { message: 'Picking several needs options to pick from' };

// An answer's message is the options and the text together, which must fit in a message.
const LONGEST_PICK =
  LIMITS.askOptions * LIMITS.askOption + (LIMITS.askOptions - 1) * OPTION_SEPARATOR.length;
export const ANSWER_TEXT_MAX = LIMITS.message - LONGEST_PICK - ANSWER_SEPARATOR.length;

const answerShape = {
  options: optionListSchema.optional(),
  text: z.string().trim().min(1).max(ANSWER_TEXT_MAX).optional(),
};
const hasAnswer = (answer: { options?: unknown; text?: unknown }) =>
  answer.options !== undefined || answer.text !== undefined;
const ANSWER_REQUIRED = { message: 'An answer needs options, text, or both' };

// Sent with a message to make it an ask. It closes `closesIn` seconds after it is sent.
export const askBodySchema = z
  .object({
    ...askCardShape,
    closesIn: z.number().int().min(1).max(LIMITS.maxAskSeconds).optional(),
  })
  .refine(hasCard, CARD_REQUIRED)
  .refine(multipleHasOptions, MULTIPLE_NEEDS_OPTIONS);
export type AskBody = z.infer<typeof askBodySchema>;

export const answerBodySchema = z.object(answerShape).refine(hasAnswer, ANSWER_REQUIRED);
export type AnswerBody = z.infer<typeof answerBodySchema>;

// What a message carries beyond its text, for code to act on. A plain message carries nothing.
export const askActionSchema = z
  .object({
    type: z.literal('ask'),
    ...askCardShape,
    closesAt: timestampSchema.optional(),
    // Set once it is answered, and kept if the answer is deleted, so it is never answered twice.
    answeredAt: timestampSchema.optional(),
  })
  .refine(hasCard, CARD_REQUIRED)
  .refine(multipleHasOptions, MULTIPLE_NEEDS_OPTIONS);
export type AskAction = z.infer<typeof askActionSchema>;

export const answerActionSchema = z
  .object({ type: z.literal('answer'), ...answerShape })
  .refine(hasAnswer, ANSWER_REQUIRED);
export type AnswerAction = z.infer<typeof answerActionSchema>;

export const actionSchema = z.discriminatedUnion('type', [askActionSchema, answerActionSchema]);
export type Action = z.infer<typeof actionSchema>;

const notificationIdSchema = z.number().int().positive();

export const storedNotificationSchema = z.object({
  id: notificationIdSchema,
  channelId: z.string(),
  channelName: z.string(),
  title: z.string(),
  message: z.string(),
  url: linkUrlSchema.nullable(),
  // The message this one replies to, or the ask it answers. Null once that message is deleted.
  replyTo: notificationIdSchema.nullable(),
  action: actionSchema.nullable(),
  createdAt: timestampSchema,
});
export type StoredNotification = z.infer<typeof storedNotificationSchema>;

// A stored notification before it has an id. Its channel's name comes from the channel.
export type NotificationFields = Omit<StoredNotification, 'id' | 'channelName'>;

// An ask comes with its answer, if it has one. Anything else has none.
export const notificationResponseSchema = z.object({
  notification: storedNotificationSchema,
  answer: storedNotificationSchema.nullable(),
});
export type NotificationResponse = z.infer<typeof notificationResponseSchema>;

export const answerResponseSchema = z.object({ answer: storedNotificationSchema });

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
  replyTo: notificationIdSchema.optional(),
  ask: askBodySchema.optional(),
  push: z.boolean().optional(),
});
export type SendBody = z.infer<typeof sendBodySchema>;

export const pushEndpointBodySchema = z.object({ endpoint: z.string().min(1) });
