import { BellSlashIcon, CaretRightIcon } from '@phosphor-icons/react';
import { GlassCard } from '@/components/liquid-glass/glass-card';
import { ErrorBanner } from './ui.tsx';
import { usePush } from './usePush.ts';

// Styled like the iOS Settings "Finish Setting Up" cell: a tappable card, not a warning bar.
export function PushBanner() {
  const push = usePush();
  if (push.status !== 'off') return null;

  return (
    <div className="grid gap-2">
      <GlassCard material="tinted" className="bg-surface-subtle">
        <button
          type="button"
          disabled={!push.ready || push.pending}
          onClick={push.enable}
          className="flex min-h-[60px] w-full items-center gap-3 px-3.5 py-3 text-left disabled:opacity-60"
        >
          <span
            aria-hidden="true"
            className="flex size-8 shrink-0 items-center justify-center rounded-[7px] bg-warning text-white"
          >
            <BellSlashIcon size={18} weight="fill" />
          </span>
          <span className="grid min-w-0 flex-1 gap-0.5">
            <span className="text-[15px] leading-tight font-medium text-ink">
              Turn On Notifications
            </span>
            <span className="text-[13px] leading-tight text-ink-secondary">
              You won't get alerts on this device.
            </span>
          </span>
          <CaretRightIcon size={14} weight="bold" className="shrink-0 text-ink-tertiary" />
        </button>
      </GlassCard>
      <ErrorBanner message={push.error} />
    </div>
  );
}
