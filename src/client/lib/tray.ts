import { notificationDataSchema, type NotificationData } from '../../shared/push.ts';

// Closes the system notifications whose data matches. Best effort: a browser without a service
// worker or getNotifications just keeps them, which is no worse than before.
async function closeWhere(matches: (data: NotificationData) => boolean): Promise<void> {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration === undefined) return;
    for (const shown of await registration.getNotifications()) {
      const data = notificationDataSchema.safeParse(shown.data);
      if (data.success && matches(data.data)) shown.close();
    }
  } catch (error) {
    console.warn('could not close system notifications', error);
  }
}

// Called once a notification is read or deleted in the app, so the lock screen does not keep it.
export function dismissFromTray(notificationId: number): Promise<void> {
  return closeWhere((data) => data.notificationId === notificationId);
}

export function dismissChannelFromTray(channelId: string): Promise<void> {
  return closeWhere((data) => data.channelId === channelId);
}
