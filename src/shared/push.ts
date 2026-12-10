import { z } from 'zod';

export const pushPayloadSchema = z.object({
  title: z.string(),
  message: z.string(),
  channel: z.string(),
  // Absent for pushes with no stored notification behind them, like the test push.
  notificationId: z.number().int().positive().optional(),
});
export type PushPayload = z.infer<typeof pushPayloadSchema>;

// Posted by the service worker to open windows when a push arrives.
export const swMessageSchema = z.object({ type: z.literal('notification-received') });
export type SwMessage = z.infer<typeof swMessageSchema>;
export const NOTIFICATION_RECEIVED: SwMessage = { type: 'notification-received' };
