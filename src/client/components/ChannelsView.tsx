import { useId, useState, type FormEvent } from 'react';
import { CaretRightIcon } from '@phosphor-icons/react';
import { api } from '../api.ts';
import { LIMITS } from '../../shared/limits.ts';
import type { Channel } from '../../shared/schemas.ts';
import { channelsLoader, configLoader, useAction, useResource } from '../hooks.ts';
import { pluralize } from '../lib/format.ts';
import { KeyList, RevealedKeyPage, type RevealedKey } from './Keys.tsx';
import { RetentionInput } from './RetentionInput.tsx';
import {
  Button,
  ChannelListSkeleton,
  DestructiveActionRow,
  EmptyState,
  ErrorBanner,
  FieldInput,
  GroupSection,
  InlineConfirm,
  LoadFailure,
  SubpageHeader,
} from './ui.tsx';

type ChannelScreen =
  | { view: 'list' }
  | { view: 'create' }
  | { view: 'detail'; channelId: string }
  | { view: 'rename'; channelId: string };

function NewChannelPage({
  onBack,
  onCreated,
}: {
  onBack: () => void;
  onCreated: (channelId: string, channelName: string, key: string) => void;
}) {
  const formId = useId();
  const [name, setName] = useState('');
  const action = useAction();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed === '') return;
    void action.run(async () => {
      const created = await api.createChannel(trimmed);
      onCreated(created.channel.id, created.channel.name, created.key.key);
    });
  };

  return (
    <div className="grid gap-5">
      <SubpageHeader
        title="New channel"
        backLabel="Back to channels"
        onBack={onBack}
        action={
          <Button
            type="submit"
            form={formId}
            variant="ghost"
            size="lg"
            loading={action.pending}
            disabled={name.trim() === ''}
          >
            Save
          </Button>
        }
      />
      <form id={formId} onSubmit={submit} className="grid gap-4">
        <FieldInput
          aria-label="Channel name"
          placeholder="Channel name"
          value={name}
          maxLength={LIMITS.channelName}
          onValueChange={setName}
          autoFocus
          required
        />
        <ErrorBanner message={action.error} />
      </form>
    </div>
  );
}

function RenameChannelPage({
  channel,
  onBack,
  onRenamed,
}: {
  channel: Channel;
  onBack: () => void;
  onRenamed: () => void;
}) {
  const formId = useId();
  const [draft, setDraft] = useState(channel.name);
  const action = useAction();
  const trimmed = draft.trim();
  const unchanged = trimmed === '' || trimmed === channel.name;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (unchanged) return;
    void action.run(async () => {
      await api.updateChannel(channel.id, { name: trimmed });
      onRenamed();
    });
  };

  return (
    <div className="grid gap-5">
      <SubpageHeader
        title="Rename channel"
        backLabel="Back to channel"
        onBack={onBack}
        action={
          <Button
            type="submit"
            form={formId}
            variant="ghost"
            size="lg"
            loading={action.pending}
            disabled={unchanged}
          >
            Save
          </Button>
        }
      />
      <form id={formId} onSubmit={submit} className="grid gap-4">
        <FieldInput
          aria-label="Channel name"
          placeholder="Channel name"
          value={draft}
          maxLength={LIMITS.channelName}
          onValueChange={setDraft}
          autoFocus
          required
        />
        <ErrorBanner message={action.error} />
      </form>
    </div>
  );
}

type DetailProps = {
  channel: Channel;
  defaultDays: number;
  onBack: () => void;
  onRename: () => void;
  onChanged: () => void;
  onKeyIssued: (key: RevealedKey) => void;
};

function ChannelDetail({
  channel,
  defaultDays,
  onBack,
  onRename,
  onChanged,
  onKeyIssued,
}: DetailProps) {
  const action = useAction();
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const handleDelete = () => {
    void action.run(async () => {
      await api.deleteChannel(channel.id);
      onBack();
      onChanged();
    });
  };

  return (
    <div className="grid gap-6">
      <SubpageHeader
        title={channel.name}
        backLabel="Back to channels"
        onBack={onBack}
        action={
          <Button variant="ghost" size="lg" disabled={action.pending} onClick={onRename}>
            Edit
          </Button>
        }
      />

      <KeyList channel={channel} onChanged={onChanged} onKeyIssued={onKeyIssued} />

      <GroupSection title="Retention">
        <div className="py-3">
          <RetentionInput
            key={channel.retentionDays ?? 'default'}
            label="Keep for"
            value={channel.retentionDays}
            allowDefault
            defaultDays={defaultDays}
            onSave={async (days) => {
              await api.updateChannel(channel.id, { retentionDays: days });
              onChanged();
            }}
          />
        </div>
      </GroupSection>

      {confirmingDelete ? (
        <InlineConfirm
          message={`Delete ${channel.name} and its ${pluralize(channel.notificationCount, 'notification')}? Its API keys will stop working immediately.`}
          confirmLabel="Delete channel"
          pending={action.pending}
          error={action.error}
          onConfirm={handleDelete}
          onCancel={() => setConfirmingDelete(false)}
        />
      ) : (
        <DestructiveActionRow
          label="Delete channel"
          disabled={action.pending}
          onClick={() => setConfirmingDelete(true)}
        />
      )}
    </div>
  );
}

function channelSummary(channel: Channel, defaultDays: number): string {
  const activeKeys = channel.keys.filter((key) => key.revokedAt === null).length;
  const days = channel.retentionDays ?? defaultDays;
  return `${pluralize(channel.notificationCount, 'notification')} · ${days}d · ${pluralize(activeKeys, 'key')}`;
}

export function ChannelsView() {
  const channels = useResource(channelsLoader);
  const config = useResource(configLoader);
  const [screen, setScreen] = useState<ChannelScreen>({ view: 'list' });
  const [revealed, setRevealed] = useState<RevealedKey | null>(null);

  const reload = () => {
    channels.reload();
    config.reload();
  };

  if (channels.error !== null && channels.data === null) {
    return <LoadFailure error={channels.error} onRetry={channels.reload} />;
  }
  if (channels.data === null || config.data === null) {
    return (
      <div className="grid gap-4">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <h1 className="text-[22px] leading-none font-bold tracking-tight text-ink">Channels</h1>
          <Button variant="ghost" size="sm" disabled className="-mr-3">
            New channel
          </Button>
        </div>
        <ChannelListSkeleton />
      </div>
    );
  }

  const { defaultRetentionDays } = config.data;
  const findChannel = (id: string) =>
    channels.data?.channels.find((channel) => channel.id === id) ?? null;

  if (revealed !== null) {
    return <RevealedKeyPage revealed={revealed} onDismiss={() => setRevealed(null)} />;
  }

  if (screen.view === 'create') {
    return (
      <NewChannelPage
        onBack={() => setScreen({ view: 'list' })}
        onCreated={(channelId, channelName, key) => {
          setRevealed({ channelName, key });
          setScreen({ view: 'detail', channelId });
          reload();
        }}
      />
    );
  }

  if (screen.view === 'rename') {
    const channel = findChannel(screen.channelId);
    if (channel !== null) {
      return (
        <RenameChannelPage
          key={channel.id}
          channel={channel}
          onBack={() => setScreen({ view: 'detail', channelId: channel.id })}
          onRenamed={() => {
            setScreen({ view: 'detail', channelId: channel.id });
            reload();
          }}
        />
      );
    }
  }

  if (screen.view === 'detail') {
    const channel = findChannel(screen.channelId);
    if (channel !== null) {
      return (
        <ChannelDetail
          channel={channel}
          defaultDays={defaultRetentionDays}
          onBack={() => setScreen({ view: 'list' })}
          onRename={() => setScreen({ view: 'rename', channelId: channel.id })}
          onChanged={reload}
          onKeyIssued={setRevealed}
        />
      );
    }
  }

  return (
    <div className="grid gap-4">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h1 className="text-[22px] leading-none font-bold tracking-tight text-ink">Channels</h1>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setScreen({ view: 'create' })}
          className="-mr-3"
        >
          New channel
        </Button>
      </div>

      {channels.data.channels.length === 0 ? (
        <EmptyState
          title="No channels yet"
          description="Create a channel to issue an API key and start sending notifications."
        />
      ) : (
        <ul className="-mx-4 divide-y divide-hairline border-y border-hairline">
          {channels.data.channels.map((channel) => (
            <li key={channel.id}>
              <button
                type="button"
                onClick={() => setScreen({ view: 'detail', channelId: channel.id })}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left active:bg-tint"
              >
                <div className="grid min-w-0 gap-0.5">
                  <span className="truncate text-[15px] font-semibold text-ink">
                    {channel.name}
                  </span>
                  <span className="truncate text-[13px] text-ink-secondary">
                    {channelSummary(channel, defaultRetentionDays)}
                  </span>
                </div>
                <CaretRightIcon size={15} className="shrink-0 text-ink-tertiary" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
