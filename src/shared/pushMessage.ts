import { isHttpUrl, isPositiveInt, isRecord } from './guards.ts';
import { launchPath } from './launch.ts';
import type { NotificationData, PushPayload } from './push.ts';

// Safari on iOS 18.4 and later shows a non-mutable Declarative Web Push message itself, without
// waking the web app, so a push never waits in the queue for an app that is slow to wake. Other
// browsers hand the same JSON to the service worker, which reads it with readPushMessage.
export const DECLARATIVE_WEB_PUSH = 8030;

export type PushMessage = {
  web_push: typeof DECLARATIVE_WEB_PUSH;
  notification: {
    title: string;
    body: string;
    navigate: string;
    data: NotificationData;
  };
};

export type ShownPush = { title: string; body: string; data: NotificationData };

// A tap goes to the message's link, or else opens the app at the message.
export function encodePushMessage(payload: PushPayload, appOrigin: string): PushMessage {
  const data: NotificationData = {};
  if (payload.notificationId !== undefined) data.notificationId = payload.notificationId;
  if (payload.channelId !== undefined) data.channelId = payload.channelId;
  if (payload.url !== undefined) data.url = payload.url;
  return {
    web_push: DECLARATIVE_WEB_PUSH,
    notification: {
      title: payload.title,
      body: payload.message,
      navigate: payload.url ?? new URL(launchPath(payload.notificationId), appOrigin).href,
      data,
    },
  };
}

export function readPushMessage(value: unknown): ShownPush | null {
  if (!isRecord(value) || value.web_push !== DECLARATIVE_WEB_PUSH) return null;
  const { notification } = value;
  if (!isRecord(notification)) return null;
  const { title, body } = notification;
  if (typeof title !== 'string' || title === '' || typeof body !== 'string') return null;
  const data = notification.data === undefined ? {} : parseNotificationData(notification.data);
  return data === null ? null : { title, body, data };
}

export function parseNotificationData(value: unknown): NotificationData | null {
  if (!isRecord(value)) return null;
  const data: NotificationData = {};

  if (value.notificationId !== undefined) {
    if (!isPositiveInt(value.notificationId)) return null;
    data.notificationId = value.notificationId;
  }
  if (value.channelId !== undefined) {
    if (typeof value.channelId !== 'string') return null;
    data.channelId = value.channelId;
  }
  if (value.url !== undefined) {
    if (!isHttpUrl(value.url)) return null;
    data.url = value.url;
  }

  return data;
}
