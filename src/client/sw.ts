import { NOTIFICATION_RECEIVED, pushPayloadSchema, type PushPayload } from '../shared/push.ts';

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
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(payload.title, { body: payload.message }),
      tellOpenWindows(),
    ]),
  );
});

async function focusOrOpen(): Promise<void> {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const existing = windows[0];
  if (existing !== undefined) await existing.focus();
  else await self.clients.openWindow('/');
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(focusOrOpen());
});
