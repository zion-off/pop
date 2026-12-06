import { ErrorText } from './ui.tsx';
import { usePush } from './usePush.ts';

export function PushBanner() {
  const push = usePush();
  if (push.status !== 'off') return null;

  return (
    <div role="status">
      <p>Notifications are off on this device.</p>
      <button type="button" disabled={!push.ready || push.pending} onClick={push.enable}>
        Enable notifications
      </button>
      <ErrorText message={push.error} />
    </div>
  );
}
