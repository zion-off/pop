// Where a tapped notification opens the app. The app reads the parameter on load and moves to the
// notification's route.
export const LAUNCH_NOTIFICATION_PARAM = 'notification';

export function launchPath(notificationId: number | undefined): string {
  return notificationId === undefined ? '/' : `/?${LAUNCH_NOTIFICATION_PARAM}=${notificationId}`;
}
