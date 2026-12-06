import { useState } from 'react';
import {
  CaretDownIcon,
  CaretRightIcon,
  CheckIcon,
  CopyIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { api } from '../api.ts';
import type { Channel } from '../../shared/schemas.ts';
import { useAction } from '../hooks.ts';
import { formatTime } from '../lib/format.ts';
import { SwipeableRow } from './SwipeableRow.tsx';
import { Button, CopyBox, ErrorBanner, GroupSection, StatusDot } from './ui.tsx';

export type RevealedKey = { channelName: string; key: string };

function curlExample(key: string): string {
  return [
    `curl -X POST ${window.location.origin}/api/send \\`,
    `  -H "Authorization: Bearer ${key}" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '{"title": "Hello", "message": "It works"}'`,
  ].join('\n');
}

export function RevealedKeyPanel({
  revealed,
  onDismiss,
}: {
  revealed: RevealedKey;
  onDismiss: () => void;
}) {
  const [showCurl, setShowCurl] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const action = useAction();
  const example = curlExample(revealed.key);

  const copyCurl = () =>
    void action.run(async () => {
      await navigator.clipboard.writeText(example);
      setCopiedCurl(true);
    });

  return (
    <section
      aria-label="New API key"
      className="-mx-4 grid gap-3.5 border-y border-hairline bg-surface-subtle px-4 py-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[16px] font-semibold text-ink">New key for {revealed.channelName}</h2>
        <Button variant="ghost" size="sm" onClick={onDismiss}>
          Done
        </Button>
      </div>
      <div className="flex items-start gap-2 rounded-lg bg-warning-tint px-3 py-2 text-[13px] text-ink">
        <WarningIcon size={16} weight="fill" className="mt-0.5 shrink-0 text-warning" />
        <span>Copy this key now. It will not be shown again.</span>
      </div>
      <CopyBox text={revealed.key} />
      <div className="grid gap-2">
        <button
          type="button"
          aria-expanded={showCurl}
          onClick={() => setShowCurl((open) => !open)}
          className="flex min-h-10 items-center gap-1.5 py-2 text-left text-[13px] text-ink-secondary active:opacity-60"
        >
          {showCurl ? <CaretDownIcon size={14} /> : <CaretRightIcon size={14} />}
          <span>Example curl command</span>
        </button>
        {showCurl && (
          <div className="grid gap-2">
            <pre className="overflow-x-auto rounded-lg border border-hairline bg-surface px-3.5 py-2.5 font-mono text-[13px] text-ink">
              {example}
            </pre>
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" onClick={copyCurl}>
                {copiedCurl ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
                {copiedCurl ? 'Copied' : 'Copy command'}
              </Button>
            </div>
          </div>
        )}
      </div>
      <ErrorBanner message={action.error} />
    </section>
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

  const revoke = (id: string) =>
    void action.run(async () => {
      await api.revokeKey(id);
      setSwipedId(null);
      onChanged();
    });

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
        <Button
          variant="ghost"
          size="sm"
          loading={action.pending}
          onClick={issue}
          className="-mr-3"
        >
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
            onDelete={() => revoke(key.id)}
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
      {action.error !== null && (
        <div className="border-t border-hairline py-3">
          <ErrorBanner message={action.error} />
        </div>
      )}
    </GroupSection>
  );
}
