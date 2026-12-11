import { swMessageSchema } from '../../shared/push.ts';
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

// Calls back with the notification the user tapped while the app was already open.
export function listenForNotificationTaps(open: (notificationId: number) => void): void {
  navigator.serviceWorker?.addEventListener('message', (event: MessageEvent) => {
    const message = swMessageSchema.safeParse(event.data);
    if (message.success && message.data.type === 'open-notification') {
      open(message.data.notificationId);
    }
  });
}
