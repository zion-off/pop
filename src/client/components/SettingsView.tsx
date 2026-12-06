import { useState } from 'react';
import { api } from '../api.ts';
import { useAction, useResource } from '../hooks.ts';
import { formatTime } from '../lib/format.ts';
import { registerPasskey } from '../lib/passkeys.ts';
import { RetentionInput } from './RetentionInput.tsx';
import { ErrorText, LoadFailure, Section } from './ui.tsx';
import { usePush } from './usePush.ts';

function PushSection() {
  const push = usePush();

  return (
    <Section title="Notifications on this device">
      {push.status === null && <p>Checking…</p>}
      {push.status === 'unsupported' && (
        <p>This browser cannot receive push notifications. Open pop from your Home Screen.</p>
      )}
      {push.status === 'denied' && (
        <p>Notifications are blocked. Allow them for pop in the system settings.</p>
      )}
      {push.status === 'off' && (
        <button type="button" disabled={!push.ready || push.pending} onClick={push.enable}>
          Enable notifications
        </button>
      )}
      {push.status === 'on' && (
        <div>
          <p>Notifications are on.</p>
          <button type="button" disabled={push.pending} onClick={push.sendTest}>
            Send test
          </button>{' '}
          <button type="button" disabled={push.pending} onClick={push.disable}>
            Turn off
          </button>
        </div>
      )}
      {push.result !== null && <p role="status">{push.result}</p>}
      <ErrorText message={push.error} />
    </Section>
  );
}

function RetentionSection() {
  const config = useResource(api.config);

  return (
    <Section title="Default retention">
      {config.error !== null && config.data === null && (
        <LoadFailure error={config.error} onRetry={config.reload} />
      )}
      {config.data !== null && (
        <RetentionInput
          key={config.data.defaultRetentionDays}
          label="Keep notifications for"
          value={config.data.defaultRetentionDays}
          allowDefault={false}
          defaultDays={config.data.defaultRetentionDays}
          onSave={async (days) => {
            if (days === null) return;
            await api.setDefaultRetention(days);
            config.reload();
          }}
        />
      )}
      <p>Channels without their own setting use this.</p>
    </Section>
  );
}

function PasskeysSection() {
  const passkeys = useResource(api.passkeys);
  const action = useAction();

  const add = () =>
    void action.run(async () => {
      await registerPasskey(undefined);
      passkeys.reload();
    });

  const remove = (id: string) => {
    if (!window.confirm('Remove this passkey?')) return;
    void action.run(async () => {
      await api.removePasskey(id);
      passkeys.reload();
    });
  };

  const list = passkeys.data?.passkeys ?? [];

  return (
    <Section title="Passkeys">
      {passkeys.error !== null && passkeys.data === null && (
        <LoadFailure error={passkeys.error} onRetry={passkeys.reload} />
      )}
      <ul>
        {list.map((passkey) => (
          <li key={passkey.id}>
            Added {formatTime(passkey.createdAt)}{' '}
            <button
              type="button"
              disabled={action.pending || list.length < 2}
              onClick={() => remove(passkey.id)}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <button type="button" disabled={action.pending} onClick={add}>
        Add another passkey
      </button>
      <ErrorText message={action.error} />
    </Section>
  );
}

export function SettingsView({ onSignedOut }: { onSignedOut: () => void }) {
  const action = useAction();

  const signOut = () =>
    void action.run(async () => {
      await api.logout();
      onSignedOut();
    });

  return (
    <div>
      <PushSection />
      <RetentionSection />
      <PasskeysSection />
      <Section title="Account">
        <button type="button" disabled={action.pending} onClick={signOut}>
          Sign out
        </button>
        <ErrorText message={action.error} />
      </Section>
    </div>
  );
}
