import { useState } from 'react';
import { api } from '../api.ts';
import type { Channel } from '../../shared/schemas.ts';
import { useAction } from '../hooks.ts';
import { formatTime } from '../lib/format.ts';
import { ErrorText } from './ui.tsx';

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
  const [copied, setCopied] = useState(false);
  const action = useAction();

  const copy = () =>
    void action.run(async () => {
      await navigator.clipboard.writeText(revealed.key);
      setCopied(true);
    });

  return (
    <section aria-label="New API key">
      <h3>API key for {revealed.channelName}</h3>
      <p>Copy it now. It will not be shown again.</p>
      <code>{revealed.key}</code>
      <div>
        <button type="button" onClick={copy}>
          {copied ? 'Copied' : 'Copy key'}
        </button>
      </div>
      <ErrorText message={action.error} />
      <pre>{curlExample(revealed.key)}</pre>
      <button type="button" onClick={onDismiss}>
        I have saved it
      </button>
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

  const revoke = (id: string, hint: string) => {
    if (!window.confirm(`Revoke the key ending in ${hint}? Anything using it stops working.`)) {
      return;
    }
    void action.run(async () => {
      await api.revokeKey(id);
      onChanged();
    });
  };

  const issue = () =>
    void action.run(async () => {
      const { key } = await api.createKey(channel.id);
      onKeyIssued({ channelName: channel.name, key: key.key });
      onChanged();
    });

  return (
    <div>
      <h4>API keys</h4>
      <ul>
        {channel.keys.map((key) => (
          <li key={key.id}>
            …{key.hint} · created {formatTime(key.createdAt)}
            {key.revokedAt === null ? (
              <>
                {' '}
                <button
                  type="button"
                  disabled={action.pending}
                  onClick={() => revoke(key.id, key.hint)}
                >
                  Revoke
                </button>
              </>
            ) : (
              ` · revoked ${formatTime(key.revokedAt)}`
            )}
          </li>
        ))}
      </ul>
      <button type="button" disabled={action.pending} onClick={issue}>
        New key
      </button>
      <ErrorText message={action.error} />
    </div>
  );
}
