import type { NotificationData, PushPayload, SwMessage } from '../shared/push.ts';

declare const self: ServiceWorkerGlobalScope;

const FALLBACK: PushPayload = { title: 'pop', message: 'New notification', channel: 'pop' };
const NOTIFICATION_RECEIVED: SwMessage = { type: 'notification-received' };

function notificationPath(id: number): string {
  return `#/notifications/${id}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

function parseNotificationData(value: unknown): NotificationData | null {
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

function parsePushPayload(value: unknown): PushPayload | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.title !== 'string' ||
    typeof value.message !== 'string' ||
    typeof value.channel !== 'string'
  ) {
    return null;
  }

  const data = parseNotificationData(value);
  if (data === null) return null;

  return {
    title: value.title,
    message: value.message,
    channel: value.channel,
    ...data,
  };
}

function toNotificationData(payload: PushPayload): NotificationData {
  const data: NotificationData = {};
  if (payload.notificationId !== undefined) data.notificationId = payload.notificationId;
  if (payload.channelId !== undefined) data.channelId = payload.channelId;
  if (payload.url !== undefined) data.url = payload.url;
  return data;
}

function readPayload(event: PushEvent): PushPayload {
  const text = event.data?.text();
  if (text === undefined) return FALLBACK;
  try {
    return parsePushPayload(JSON.parse(text)) ?? FALLBACK;
  } catch {
    return FALLBACK;
  }
}

async function tellOpenWindows(): Promise<void> {
  const windows = await self.clients.matchAll({ type: 'window' });
  for (const client of windows) client.postMessage(NOTIFICATION_RECEIVED);
}

// Safari revokes a subscription whose pushes do not show a notification, so
// every push shows one.
self.addEventListener('push', (event) => {
  const payload = readPayload(event);
  const data = toNotificationData(payload);
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(payload.title, { body: payload.message, data }),
      tellOpenWindows(),
    ]),
  );
});

// An open window is told which notification to show, since it may not be
// controlled by this worker and so cannot be navigated from here.
async function focusOrOpen(notificationId: number | undefined): Promise<void> {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const existing = windows[0];
  if (existing !== undefined) {
    if (notificationId !== undefined) {
      const message: SwMessage = { type: 'open-notification', notificationId };
      existing.postMessage(message);
    }
    await existing.focus();
  } else {
    await self.clients.openWindow(
      notificationId === undefined ? '/' : `/${notificationPath(notificationId)}`,
    );
  }
}

// A notification with a link opens the link. Any other, or one whose link the platform will not
// open (openWindow can reject or resolve to null), opens the app at the notification.
async function openTapped(data: NotificationData): Promise<void> {
  if (data.url !== undefined) {
    const opened = await self.clients.openWindow(data.url).catch(() => null);
    if (opened !== null) return;
  }
  await focusOrOpen(data.notificationId);
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(openTapped(parseNotificationData(event.notification.data) ?? {}));
});
