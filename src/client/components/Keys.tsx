import { useState } from 'react';
import { CaretDownIcon, CaretRightIcon, CopyIcon } from '@phosphor-icons/react';
import { api } from '../api.ts';
import type { Channel } from '../../shared/schemas.ts';
import { useAction } from '../hooks.ts';
import { formatTime } from '../lib/format.ts';
import { SwipeableRow } from './SwipeableRow.tsx';
import { toast } from '@/components/liquid-glass/glass-toast';
import { Button, ErrorBanner, GroupSection, StatusDot, useConfirm } from './ui.tsx';
import { Screen } from './Screen.tsx';

export type RevealedKey = { channelName: string; key: string };

function curlExample(key: string): string {
  return [
    `curl -X POST ${window.location.origin}/api/send \\`,
    `  -H "Authorization: Bearer ${key}" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '{"title": "Hello", "message": "It works"}'`,
  ].join('\n');
}

export function RevealedKeyPage({
  revealed,
  onDismiss,
}: {
  revealed: RevealedKey;
  onDismiss: () => void;
}) {
  const action = useAction();
  const example = curlExample(revealed.key);

  const copy = (what: string, text: string) =>
    void action.run(async () => {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied`);
    });

  return (
    <Screen
      gap={6}
      header={
        <div className="grid min-h-11 grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div />
          <h2 className="min-w-0 truncate text-center text-[17px] leading-none font-semibold text-ink">
            New key
          </h2>
          <div className="flex justify-end">
            <Button variant="ghost" onClick={onDismiss}>
              Done
            </Button>
          </div>
        </div>
      }
    >
      <p className="text-[14px] text-ink-secondary">
        Copy this key for <span className="font-medium text-ink">{revealed.channelName}</span> now.
        It will not be shown again.
      </p>

      <GroupSection
        title="API key"
        headerAction={
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            aria-label="Copy key"
            onClick={() => copy('Key', revealed.key)}
          >
            <CopyIcon size={16} />
          </Button>
        }
      >
        <div className="-mx-4 overflow-x-auto border-b border-hairline px-4 py-3.5">
          <code className="block w-max font-mono text-[14px] whitespace-nowrap select-all text-ink">
            {revealed.key}
          </code>
        </div>
      </GroupSection>

      <GroupSection
        title="Example"
        headerAction={
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            aria-label="Copy example"
            onClick={() => copy('Example', example)}
          >
            <CopyIcon size={16} />
          </Button>
        }
      >
        <div className="-mx-4 overflow-x-auto border-b border-hairline px-4 py-3.5">
          <pre className="w-max font-mono text-[13px] leading-relaxed text-ink-secondary">
            {example}
          </pre>
        </div>
      </GroupSection>

      <ErrorBanner message={action.error} />
    </Screen>
  );
}

type KeyListProps = {
  channel: Channel;
  onChanged: () => void;
  onKeyIssued: (key: RevealedKey) => void;
};

export function KeyList({ channel, onChanged, onKeyIssued }: KeyListProps) {
  const action = useAction();
  const [swipedId, setSwipedId] = useState<string | null>(null);
  const [showRevoked, setShowRevoked] = useState(false);

  const activeKeys = channel.keys.filter((key) => key.revokedAt === null);
  const revokedKeys = channel.keys.filter((key) => key.revokedAt !== null);

  const confirm = useConfirm();

  const revoke = (id: string, hint: string) => {
    setSwipedId(null);
    confirm.ask({
      title: `Revoke the key ending in ${hint}?`,
      description: 'Anything using it will stop working.',
      confirmLabel: 'Revoke Key',
      onConfirm: async () => {
        await api.revokeKey(id);
        onChanged();
      },
    });
  };

  const issue = () =>
    void action.run(async () => {
      const { key } = await api.createKey(channel.id);
      onKeyIssued({ channelName: channel.name, key: key.key });
      onChanged();
    });

  return (
    <GroupSection
      title="API keys"
      headerAction={
        <Button variant="ghost" size="sm" loading={action.pending} onClick={issue}>
          New key
        </Button>
      }
    >
      <ul className="-mx-4 divide-y divide-hairline">
        {activeKeys.map((key) => (
          <SwipeableRow
            key={key.id}
            open={swipedId === key.id}
            disabled={action.pending}
            actionLabel="Revoke"
            onOpenChange={(isOpen) => setSwipedId(isOpen ? key.id : null)}
            onDelete={() => revoke(key.id, key.hint)}
          >
            <div className="grid min-w-0 gap-0.5 px-4 py-3">
              <span className="font-mono text-[14px] text-ink">…{key.hint}</span>
              <span className="text-[12px] text-ink-secondary">
                Created {formatTime(key.createdAt)}
              </span>
            </div>
          </SwipeableRow>
        ))}
        {activeKeys.length === 0 && (
          <li className="px-4 py-3 text-[14px] text-ink-secondary">No active keys.</li>
        )}
        {revokedKeys.length > 0 && (
          <li className="px-4">
            <button
              type="button"
              aria-expanded={showRevoked}
              onClick={() => setShowRevoked((open) => !open)}
              className="flex w-full items-center justify-between py-2.5 text-left text-[13px] text-ink-secondary"
            >
              <span>Revoked ({revokedKeys.length})</span>
              {showRevoked ? (
                <CaretDownIcon size={14} className="text-ink-tertiary" />
              ) : (
                <CaretRightIcon size={14} className="text-ink-tertiary" />
              )}
            </button>
            {showRevoked && (
              <ul className="divide-y divide-hairline border-t border-hairline">
                {revokedKeys.map((key) => (
                  <li key={key.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="grid min-w-0 gap-0.5">
                      <span className="font-mono text-[14px] text-ink-secondary">…{key.hint}</span>
                      <span className="text-[12px] text-ink-tertiary">
                        {key.revokedAt !== null ? `Revoked ${formatTime(key.revokedAt)}` : ''}
                      </span>
                    </div>
                    <StatusDot tone="neutral" label="Revoked" />
                  </li>
                ))}
              </ul>
            )}
          </li>
        )}
      </ul>
      {confirm.dialog}
      <ErrorBanner message={action.error} />
    </GroupSection>
  );
}
