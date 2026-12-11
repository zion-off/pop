import {
  NOTIFICATION_RECEIVED,
  notificationDataSchema,
  notificationPath,
  pushPayloadSchema,
  type NotificationData,
  type PushPayload,
  type SwMessage,
} from '../shared/push.ts';

declare const self: ServiceWorkerGlobalScope;

const FALLBACK: PushPayload = { title: 'pop', message: 'New notification', channel: 'pop' };

function readPayload(event: PushEvent): PushPayload {
  const text = event.data?.text();
  if (text === undefined) return FALLBACK;
  try {
    const parsed = pushPayloadSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : FALLBACK;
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
  const data: NotificationData = notificationDataSchema.parse(payload);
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
  const data = notificationDataSchema.safeParse(event.notification.data);
  event.waitUntil(openTapped(data.success ? data.data : {}));
});
