import { isPositiveInt, isRecord } from '../shared/guards.ts';
import { launchPath } from '../shared/launch.ts';
import type { ClientMessage, NotificationData, SwMessage } from '../shared/push.ts';
import { NOTIFICATION_TAP_CHANNEL } from '../shared/pushChannel.ts';
import { parseNotificationData, readPushMessage, type ShownPush } from '../shared/pushMessage.ts';

declare const self: ServiceWorkerGlobalScope;

const FALLBACK: ShownPush = { title: 'pop', body: 'New notification', data: {} };
const NOTIFICATION_RECEIVED: SwMessage = { type: 'notification-received' };
const PENDING_TAP_TTL_MS = 30_000;

let pendingTap: { notificationId: number; expiresAt: number } | null = null;

function rememberTap(notificationId: number): void {
  pendingTap = { notificationId, expiresAt: Date.now() + PENDING_TAP_TTL_MS };
}

function consumePendingTap(): number | null {
  if (pendingTap === null) return null;
  const { notificationId, expiresAt } = pendingTap;
  pendingTap = null;
  return Date.now() <= expiresAt ? notificationId : null;
}

function parseClientMessage(value: unknown): ClientMessage | null {
  if (!isRecord(value) || typeof value.type !== 'string') return null;
  if (value.type === 'consume-pending-notification') {
    return { type: 'consume-pending-notification' };
  }
  if (value.type === 'ack-notification' && isPositiveInt(value.notificationId)) {
    return { type: 'ack-notification', notificationId: value.notificationId };
  }
  return null;
}

function readPayload(event: PushEvent): ShownPush {
  const text = event.data?.text();
  if (text === undefined) return FALLBACK;
  try {
    return readPushMessage(JSON.parse(text)) ?? FALLBACK;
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
  const { title, body, data } = readPayload(event);
  event.waitUntil(
    Promise.all([self.registration.showNotification(title, { body, data }), tellOpenWindows()]),
  );
});

self.addEventListener('install', () => {
  void self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  const message = parseClientMessage(event.data);
  if (message === null) return;
  if (message.type === 'ack-notification') {
    if (pendingTap?.notificationId === message.notificationId) pendingTap = null;
    return;
  }
  const notificationId = consumePendingTap();
  if (notificationId !== null && event.source && 'postMessage' in event.source) {
    const reply: SwMessage = { type: 'open-notification', notificationId };
    event.source.postMessage(reply);
  }
});

function isAppWindow(client: WindowClient): boolean {
  try {
    return new URL(client.url).pathname === '/';
  } catch {
    return false;
  }
}

function pickAppWindow(windows: readonly WindowClient[]): WindowClient | undefined {
  const appWindows = windows.filter(isAppWindow);
  const candidates = appWindows.length > 0 ? appWindows : windows;
  return (
    candidates.find((client) => client.focused) ??
    candidates.find((client) => client.visibilityState === 'visible') ??
    candidates[0]
  );
}

function broadcastTap(message: SwMessage): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(NOTIFICATION_TAP_CHANNEL);
    channel.postMessage(message);
    channel.close();
  } catch {
    // Best-effort fallback alongside Client.postMessage.
  }
}

function deliverTap(client: WindowClient, notificationId: number): void {
  const message: SwMessage = { type: 'open-notification', notificationId };
  client.postMessage(message);
  broadcastTap(message);
}

// Focus before messaging so a suspended PWA wakes up first, and remember the tap
// so a client that reloads or missed the message while thawing can still claim it.
async function focusOrOpen(notificationId: number | undefined): Promise<void> {
  if (notificationId !== undefined) rememberTap(notificationId);
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const existing = pickAppWindow(windows);
  if (existing === undefined) {
    await self.clients.openWindow(launchPath(notificationId));
    return;
  }
  if (existing.visibilityState === 'visible') {
    if (notificationId !== undefined) deliverTap(existing, notificationId);
    await existing.focus().catch(() => existing);
    return;
  }
  const target = (await existing.focus().catch(() => existing)) ?? existing;
  if (notificationId !== undefined) deliverTap(target, notificationId);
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
