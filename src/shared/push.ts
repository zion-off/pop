import { z } from 'zod';

export const pushPayloadSchema = z.object({
  title: z.string(),
  message: z.string(),
  channel: z.string(),
  // Absent for pushes with no stored notification behind them, like the test push.
  notificationId: z.number().int().positive().optional(),
});
export type PushPayload = z.infer<typeof pushPayloadSchema>;

// Attached to a shown notification so a tap can open it.
export const notificationDataSchema = z.object({
  notificationId: z.number().int().positive().optional(),
});
export type NotificationData = z.infer<typeof notificationDataSchema>;

export function notificationPath(id: number): string {
  return `#/notifications/${id}`;
}

// Posted by the service worker to open windows.
export const swMessageSchema = z.discriminatedUnion('type', [
  // A push arrived.
  z.object({ type: z.literal('notification-received') }),
  // The user tapped a notification while the app was already open.
  z.object({ type: z.literal('open-notification'), notificationId: z.number().int().positive() }),
]);
export type SwMessage = z.infer<typeof swMessageSchema>;
export const NOTIFICATION_RECEIVED: SwMessage = { type: 'notification-received' };

// Names the sending device's push endpoint on a message written in the app, so that device is
// left out of the push.
export const PUSH_ENDPOINT_HEADER = 'x-push-endpoint';
