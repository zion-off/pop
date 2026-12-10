import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  CaretRightIcon,
  DotsThreeIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { api } from '../api.ts';
import { LIMITS } from '../../shared/limits.ts';
import type { Channel } from '../../shared/schemas.ts';
import { channelsLoader, configLoader, useAction, useResource } from '../hooks.ts';
import { pluralize } from '../lib/format.ts';
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from '@/components/liquid-glass/glass-dropdown-menu';
import { Screen } from './Screen.tsx';
import { ChannelPush } from './ChannelPush.tsx';
import { ChannelSend } from './ChannelSend.tsx';
import { KeyList, RevealedKeyPage, type RevealedKey } from './Keys.tsx';
import { RetentionInput } from './RetentionInput.tsx';
import { SwipeableRow } from './SwipeableRow.tsx';
import {
  Button,
  RefreshButton,
  ChannelListSkeleton,
  EmptyState,
  ErrorBanner,
  FieldInput,
  GroupSection,
  LoadFailure,
  SubpageHeader,
  useConfirm,
  type ConfirmRequest,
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
    <Screen
      gap={5}
      header={
        <SubpageHeader
          title="New channel"
          backLabel="Back to channels"
          onBack={onBack}
          action={
            <Button
              type="submit"
              form={formId}
              variant="primary"
              loading={action.pending}
              disabled={name.trim() === ''}
            >
              Save
            </Button>
          }
        />
      }
    >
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
    </Screen>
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
    <Screen
      gap={5}
      header={
        <SubpageHeader
          title="Rename channel"
          backLabel="Back to channel"
          onBack={onBack}
          action={
            <Button
              type="submit"
              form={formId}
              variant="primary"
              loading={action.pending}
              disabled={unchanged}
            >
              Save
            </Button>
          }
        />
      }
    >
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
    </Screen>
  );
}

type DetailProps = {
  channel: Channel;
  defaultDays: number;
  onBack: () => void;
  onRename: () => void;
  onDelete: () => void;
  onChanged: () => void;
  onKeyIssued: (key: RevealedKey) => void;
};

function ChannelDetail({
  channel,
  defaultDays,
  onBack,
  onRename,
  onDelete,
  onChanged,
  onKeyIssued,
}: DetailProps) {
  return (
    <Screen
      gap={6}
      header={
        <SubpageHeader
          title={channel.name}
          backLabel="Back to channels"
          onBack={onBack}
          action={
            <GlassDropdownMenu>
              <GlassDropdownMenuTrigger aria-label="Channel actions" className="w-10 !px-0">
                <DotsThreeIcon size={22} />
              </GlassDropdownMenuTrigger>
              <GlassDropdownMenuContent align="end">
                <GlassDropdownMenuItem onSelect={onRename}>
                  <PencilSimpleIcon />
                  Rename
                </GlassDropdownMenuItem>
                <GlassDropdownMenuSeparator />
                <GlassDropdownMenuItem destructive onSelect={onDelete}>
                  <TrashIcon />
                  Delete Channel
                </GlassDropdownMenuItem>
              </GlassDropdownMenuContent>
            </GlassDropdownMenu>
          }
        />
      }
    >
      <ChannelSend key={channel.id} channelId={channel.id} onSent={onChanged} />

      <KeyList channel={channel} onChanged={onChanged} onKeyIssued={onKeyIssued} />

      <GroupSection title="Retention">
        <div className="py-3">
          <RetentionInput
            key={channel.id}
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

      <ChannelPush channel={channel} onChanged={onChanged} />
    </Screen>
  );
}

function channelSummary(channel: Channel, defaultDays: number): string {
  const activeKeys = channel.keys.filter((key) => key.revokedAt === null).length;
  const days = channel.retentionDays ?? defaultDays;
  return `${pluralize(channel.notificationCount, 'notification')} · ${days}d · ${pluralize(activeKeys, 'key')}`;
}

export function ChannelsView({
  onNavHiddenChange,
}: {
  onNavHiddenChange: (hidden: boolean) => void;
}) {
  const confirm = useConfirm();
  return (
    <>
      <ChannelsScreens askConfirm={confirm.ask} onNavHiddenChange={onNavHiddenChange} />
      {confirm.dialog}
    </>
  );
}

function ChannelsScreens({
  askConfirm,
  onNavHiddenChange,
}: {
  askConfirm: (request: ConfirmRequest) => void;
  onNavHiddenChange: (hidden: boolean) => void;
}) {
  const channels = useResource(channelsLoader);
  const config = useResource(configLoader);
  const [screen, setScreen] = useState<ChannelScreen>({ view: 'list' });
  const [revealed, setRevealed] = useState<RevealedKey | null>(null);
  const [swipedId, setSwipedId] = useState<string | null>(null);

  // Hidden on any page above the list, like a tab bar on a detail screen.
  const navHidden = screen.view !== 'list' || revealed !== null;
  useEffect(() => {
    onNavHiddenChange(navHidden);
    return () => onNavHiddenChange(false);
  }, [navHidden, onNavHiddenChange]);

  const reload = () => {
    channels.reload();
    config.reload();
  };

  const removeChannel = (channel: Channel) => {
    setSwipedId(null);
    askConfirm({
      title: `Delete “${channel.name}”?`,
      description: 'Its notifications and API keys are deleted too. This cannot be undone.',
      confirmLabel: 'Delete Channel',
      onConfirm: async () => {
        await api.deleteChannel(channel.id);
        setScreen({ view: 'list' });
        reload();
      },
    });
  };

  if (channels.error !== null && channels.data === null) {
    return (
      <Screen>
        <LoadFailure error={channels.error} onRetry={channels.reload} />
      </Screen>
    );
  }
  if (channels.data === null || config.data === null) {
    return (
      <Screen
        gap={4}
        header={
          <div className="flex min-h-11 items-center justify-between gap-2">
            <h1 className="text-[22px] leading-none font-bold tracking-tight text-ink">Channels</h1>
            <Button variant="ghost" iconOnly aria-label="New channel" disabled>
              <PlusIcon size={22} />
            </Button>
          </div>
        }
      >
        <ChannelListSkeleton />
      </Screen>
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
          onDelete={() => removeChannel(channel)}
          onChanged={reload}
          onKeyIssued={setRevealed}
        />
      );
    }
  }

  return (
    <Screen
      gap={4}
      onRefresh={reload}
      refreshBusy={channels.loading || config.loading}
      header={
        <div className="flex min-h-11 items-center justify-between gap-2">
          <h1 className="text-[22px] leading-none font-bold tracking-tight text-ink">Channels</h1>
          <div className="flex items-center gap-2">
            <RefreshButton onClick={reload} busy={channels.loading || config.loading} />
            <Button
              variant="ghost"
              iconOnly
              aria-label="New channel"
              onClick={() => setScreen({ view: 'create' })}
            >
              <PlusIcon size={22} />
            </Button>
          </div>
        </div>
      }
    >
      {channels.data.channels.length === 0 ? (
        <EmptyState
          title="No channels yet"
          description="Create a channel to issue an API key and start sending notifications."
        />
      ) : (
        <ul className="-mx-4 divide-y divide-hairline border-y border-hairline">
          {channels.data.channels.map((channel) => (
            <SwipeableRow
              key={channel.id}
              open={swipedId === channel.id}
              disabled={false}
              onOpenChange={(isOpen) => setSwipedId(isOpen ? channel.id : null)}
              onDelete={() => removeChannel(channel)}
            >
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
            </SwipeableRow>
          ))}
        </ul>
      )}
    </Screen>
  );
}
