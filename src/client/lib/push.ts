import { LAUNCH_NOTIFICATION_PARAM } from '../../shared/launch.ts';
import { swMessageSchema, type ClientMessage } from '../../shared/push.ts';
import { NOTIFICATION_TAP_CHANNEL } from '../../shared/pushChannel.ts';
import { pushSubscriptionSchema } from '../../shared/schemas.ts';
import { api } from '../api.ts';

export type PushStatus = 'unsupported' | 'denied' | 'off' | 'on';

function base64UrlToArrayBuffer(base64Url: string): ArrayBuffer {
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(base64 + padding);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function isSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

// This device's push endpoint, which the server leaves out of a push for a message sent from here.
export async function currentPushEndpoint(): Promise<string | undefined> {
  if (!isSupported()) return undefined;
  return (await currentSubscription())?.endpoint;
}

export async function readPushStatus(): Promise<PushStatus> {
  if (!isSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const subscription = await currentSubscription();
  return Notification.permission === 'granted' && subscription !== null ? 'on' : 'off';
}

// Must run directly from a tap: iOS refuses permission prompts otherwise.
export async function enablePush(vapidPublicKey: string): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notifications were not allowed.');
  const registration = await navigator.serviceWorker.getRegistration();
  if (registration === undefined) throw new Error('The service worker is not running.');
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: base64UrlToArrayBuffer(vapidPublicKey),
  });
  await api.subscribe(pushSubscriptionSchema.parse(subscription.toJSON()));
}

export async function disablePush(): Promise<void> {
  const subscription = await currentSubscription();
  if (subscription === null) return;
  await api.unsubscribe(subscription.endpoint);
  await subscription.unsubscribe();
}

// Re-registers this device's subscription so the server never holds a stale one.
export async function resyncPush(): Promise<void> {
  if (!isSupported() || Notification.permission !== 'granted') return;
  const subscription = await currentSubscription();
  if (subscription !== null) {
    await api.subscribe(pushSubscriptionSchema.parse(subscription.toJSON()));
  }
}

function postToServiceWorker(message: ClientMessage): void {
  const container = navigator.serviceWorker;
  if (container === undefined) return;
  if (container.controller !== null) {
    container.controller.postMessage(message);
    return;
  }
  void container
    .getRegistration()
    .then((registration) => {
      registration?.active?.postMessage(message);
    })
    .catch(() => {});
}

// Consumes a `?notification=<id>` launch parameter, which a tap on a notification opens, and
// rewrites the URL to the hash route.
export function consumeLaunchNotification(open: (notificationId: number) => void): void {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get(LAUNCH_NOTIFICATION_PARAM);
  if (raw === null) return;
  const id = Number(raw);
  params.delete(LAUNCH_NOTIFICATION_PARAM);
  const search = params.toString();
  const cleanPath = `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`;
  window.history.replaceState(window.history.state, '', cleanPath);
  if (Number.isInteger(id) && id > 0) {
    postToServiceWorker({ type: 'ack-notification', notificationId: id });
    open(id);
  }
}

const TAP_DEDUPE_MS = 1000;

// Calls back with the notification the user tapped while the app was open,
// suspended, or cold-launching.
export function listenForNotificationTaps(open: (notificationId: number) => void): void {
  const claimPending = () => postToServiceWorker({ type: 'consume-pending-notification' });
  let lastOpened: { id: number; at: number } | null = null;

  const handleMessage = (data: unknown) => {
    const message = swMessageSchema.safeParse(data);
    if (!message.success || message.data.type !== 'open-notification') return;
    const { notificationId } = message.data;
    const now = Date.now();
    if (
      lastOpened !== null &&
      lastOpened.id === notificationId &&
      now - lastOpened.at < TAP_DEDUPE_MS
    ) {
      return;
    }
    lastOpened = { id: notificationId, at: now };
    postToServiceWorker({ type: 'ack-notification', notificationId });
    open(notificationId);
  };

  navigator.serviceWorker?.addEventListener('message', (event: MessageEvent) => {
    handleMessage(event.data);
  });
  navigator.serviceWorker?.startMessages?.();

  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(NOTIFICATION_TAP_CHANNEL);
    channel.addEventListener('message', (event: MessageEvent) => {
      if (document.visibilityState === 'visible') handleMessage(event.data);
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') claimPending();
  });
  window.addEventListener('focus', claimPending);

  claimPending();
}
