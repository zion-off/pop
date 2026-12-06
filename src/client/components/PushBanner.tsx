import { WarningIcon } from '@phosphor-icons/react';
import { Button, ErrorBanner } from './ui.tsx';
import { usePush } from './usePush.ts';

export function PushBanner() {
  const push = usePush();
  if (push.status !== 'off') return null;

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-3 rounded-lg bg-warning-tint px-3.5 py-2.5 text-[14px] text-ink">
        <div className="flex items-center gap-2">
          <WarningIcon size={18} weight="fill" className="shrink-0 text-warning" />
          <span>Notifications are off on this device.</span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          disabled={!push.ready || push.pending}
          onClick={push.enable}
        >
          Enable
        </Button>
      </div>
      <ErrorBanner message={push.error} />
    </div>
  );
}
