import type { ClientMessage, NotificationData, PushPayload, SwMessage } from '../shared/push.ts';
import { NOTIFICATION_TAP_CHANNEL } from '../shared/pushChannel.ts';

declare const self: ServiceWorkerGlobalScope;

const FALLBACK: PushPayload = { title: 'pop', message: 'New notification', channel: 'pop' };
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
    const url = notificationId === undefined ? '/' : `/?notification=${notificationId}`;
    await self.clients.openWindow(url);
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
