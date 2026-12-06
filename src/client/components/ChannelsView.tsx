import { useState, type FormEvent } from 'react';
import { api } from '../api.ts';
import { LIMITS } from '../../shared/limits.ts';
import type { Channel } from '../../shared/schemas.ts';
import { useAction, useResource } from '../hooks.ts';
import { pluralize } from '../lib/format.ts';
import { KeyList, RevealedKeyPanel, type RevealedKey } from './Keys.tsx';
import { RetentionInput } from './RetentionInput.tsx';
import { ErrorText, LoadFailure } from './ui.tsx';

type CreateFormProps = {
  onCreated: (channelName: string, key: string) => void;
};

function CreateChannelForm({ onCreated }: CreateFormProps) {
  const [name, setName] = useState('');
  const action = useAction();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    void action.run(async () => {
      const created = await api.createChannel(trimmed);
      setName('');
      onCreated(created.channel.name, created.key.key);
    });
  };

  return (
    <form onSubmit={submit}>
      <label>
        New channel
        <input
          value={name}
          maxLength={LIMITS.channelName}
          onChange={(event) => setName(event.target.value)}
          required
        />
      </label>
      <button type="submit" disabled={action.pending || name.trim() === ''}>
        Create
      </button>
      <ErrorText message={action.error} />
    </form>
  );
}

type CardProps = {
  channel: Channel;
  defaultDays: number;
  onChanged: () => void;
  onKeyIssued: (key: RevealedKey) => void;
};

function ChannelCard({ channel, defaultDays, onChanged, onKeyIssued }: CardProps) {
  const action = useAction();

  const rename = () => {
    const next = window.prompt('Channel name', channel.name)?.trim();
    if (next === undefined || next === '' || next === channel.name) return;
    void action.run(async () => {
      await api.updateChannel(channel.id, { name: next });
      onChanged();
    });
  };

  const remove = () => {
    const warning = `Delete ${channel.name} and its ${pluralize(channel.notificationCount, 'notification')}? Its API keys stop working.`;
    if (!window.confirm(warning)) return;
    void action.run(async () => {
      await api.deleteChannel(channel.id);
      onChanged();
    });
  };

  return (
    <li>
      <h3>{channel.name}</h3>
      <p>{pluralize(channel.notificationCount, 'notification')}</p>
      <RetentionInput
        key={channel.retentionDays ?? 'default'}
        label="Keep notifications for"
        value={channel.retentionDays}
        allowDefault
        defaultDays={defaultDays}
        onSave={async (days) => {
          await api.updateChannel(channel.id, { retentionDays: days });
          onChanged();
        }}
      />
      <KeyList channel={channel} onChanged={onChanged} onKeyIssued={onKeyIssued} />
      <button type="button" disabled={action.pending} onClick={rename}>
        Rename
      </button>{' '}
      <button type="button" disabled={action.pending} onClick={remove}>
        Delete channel
      </button>
      <ErrorText message={action.error} />
    </li>
  );
}

export function ChannelsView() {
  const channels = useResource(api.channels);
  const config = useResource(api.config);
  const [revealed, setRevealed] = useState<RevealedKey | null>(null);

  const reload = () => {
    channels.reload();
    config.reload();
  };

  if (channels.error !== null && channels.data === null) {
    return <LoadFailure error={channels.error} onRetry={channels.reload} />;
  }
  if (channels.data === null || config.data === null) return <p>Loading…</p>;

  const { defaultRetentionDays } = config.data;

  return (
    <div>
      {revealed !== null && (
        <RevealedKeyPanel revealed={revealed} onDismiss={() => setRevealed(null)} />
      )}
      <CreateChannelForm
        onCreated={(channelName, key) => {
          setRevealed({ channelName, key });
          reload();
        }}
      />
      {channels.data.channels.length === 0 ? (
        <p>No channels yet.</p>
      ) : (
        <ul>
          {channels.data.channels.map((channel) => (
            <ChannelCard
              key={channel.id}
              channel={channel}
              defaultDays={defaultRetentionDays}
              onChanged={reload}
              onKeyIssued={setRevealed}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
