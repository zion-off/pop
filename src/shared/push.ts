import { z } from 'zod';

export const pushPayloadSchema = z.object({
  title: z.string(),
  message: z.string(),
  channel: z.string(),
});
export type PushPayload = z.infer<typeof pushPayloadSchema>;

export const SW_MESSAGE_TYPES = ['notification-received'] as const;
export const swMessageSchema = z.object({ type: z.enum(SW_MESSAGE_TYPES) });
