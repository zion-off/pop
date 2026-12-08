import { useEffect, useRef, useState } from 'react';
import { CaretRightIcon } from '@phosphor-icons/react';
import { api } from '../api.ts';
import type { PagedNotifications } from '../hooks.ts';
import {
  channelsLoader,
  navigateToRoute,
  useAction,
  usePagedNotifications,
  useRefreshTriggers,
  useResource,
} from '../hooks.ts';
import { formatTime } from '../lib/format.ts';
import { SquareStackIcon } from './icons.tsx';
import { PushBanner } from './PushBanner.tsx';
import { Screen } from './Screen.tsx';
import { SwipeableRow } from './SwipeableRow.tsx';
import {
  Button,
  ChannelListSkeleton,
  EmptyState,
  ErrorBanner,
  InlineConfirm,
  LoadFailure,
  NotificationListSkeleton,
  NotificationSkeletonRows,
  SubpageHeader,
} from './ui.tsx';

type Grouping = 'all' | 'channels';

type SelectedChannel = { id: string; name: string };

// Calls onVisible when scrolled near, so the next page loads without a button.
function LoadMoreSentinel({ onVisible, disabled }: { onVisible: () => void; disabled: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (element === null || disabled) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onVisible();
      },
      { rootMargin: '400px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [onVisible, disabled]);

  return <div ref={ref} aria-hidden="true" className="h-px" />;
}

function NotificationItems({
  paged,
  showChannel,
}: {
  paged: PagedNotifications;
  showChannel: boolean;
}) {
  const action = useAction();
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [swipedId, setSwipedId] = useState<number | null>(null);

  if (paged.error !== null && paged.items.length === 0) {
    return <LoadFailure error={paged.error} onRetry={paged.refresh} />;
  }
  if (paged.loading && paged.items.length === 0) {
    return <NotificationListSkeleton />;
  }
  if (!paged.loading && paged.items.length === 0) {
    return (
      <EmptyState
        title="No notifications"
        description="Notifications sent to your channels will appear here."
      />
    );
  }

  return (
    <div className="grid gap-4">
      <ErrorBanner message={paged.error ?? action.error} />
      <ul className="-mx-4 divide-y divide-hairline border-y border-hairline">
        {paged.items.map((item) => {
          const expanded = expandedId === item.id;
          return (
            <SwipeableRow
              key={item.id}
              open={swipedId === item.id}
              disabled={action.pending}
              onOpenChange={(isOpen) => setSwipedId(isOpen ? item.id : null)}
              onDelete={() => {
                void action.run(async () => {
                  await paged.remove(item.id);
                  setSwipedId(null);
                  setExpandedId((current) => (current === item.id ? null : current));
                });
              }}
            >
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setExpandedId(expanded ? null : item.id)}
                className="grid w-full gap-1 px-4 py-3.5 text-left active:bg-tint"
              >
                <div className="grid gap-0.5">
                  <span className="text-[15px] font-semibold text-ink">{item.title}</span>
                  <p
                    className={`text-[14px] text-ink-secondary ${
                      expanded ? 'whitespace-pre-wrap break-words' : 'line-clamp-2 break-words'
                    }`}
                  >
                    {item.message}
                  </p>
                </div>
                <time className="text-[12px] text-ink-tertiary">
                  {showChannel ? `${item.channelName} · ` : ''}
                  {formatTime(item.createdAt)}
                </time>
              </button>
            </SwipeableRow>
          );
        })}
        {paged.loading && <NotificationSkeletonRows count={2} />}
      </ul>
      {paged.hasMore && (
        <LoadMoreSentinel
          onVisible={paged.loadMore}
          disabled={paged.loading || paged.error !== null}
        />
      )}
    </div>
  );
}

function ChannelNotifications({
  channel,
  onBack,
}: {
  channel: SelectedChannel;
  onBack: () => void;
}) {
  const paged = usePagedNotifications(channel.id);
  const action = useAction();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const confirmClear = () => {
    void action.run(async () => {
      await api.clearChannel(channel.id);
      setConfirmOpen(false);
      paged.refresh();
    });
  };

  return (
    <Screen
      gap={4}
      onRefresh={paged.refresh}
      refreshBusy={paged.loading}
      header={
        <SubpageHeader
          title={channel.name}
          backLabel="Back to channels"
          onBack={onBack}
          action={
            <Button
              variant="ghost"
              size="lg"
              disabled={action.pending || paged.items.length === 0}
              onClick={() => setConfirmOpen(true)}
            >
              Clear
            </Button>
          }
        />
      }
    >
      {confirmOpen && (
        <InlineConfirm
          message={`Delete every notification in ${channel.name}? This cannot be undone.`}
          confirmLabel="Clear all"
          pending={action.pending}
          error={action.error}
          onConfirm={confirmClear}
          onCancel={() => setConfirmOpen(false)}
        />
      )}

      <NotificationItems paged={paged} showChannel={false} />
    </Screen>
  );
}

function useChannels() {
  const channels = useResource(channelsLoader);
  useRefreshTriggers(channels.reload);
  return channels;
}

function ChannelGroups({
  channels,
  onSelect,
}: {
  channels: ReturnType<typeof useChannels>;
  onSelect: (channel: SelectedChannel) => void;
}) {
  if (channels.error !== null && channels.data === null) {
    return <LoadFailure error={channels.error} onRetry={channels.reload} />;
  }
  if (channels.data === null) return <ChannelListSkeleton compact />;
  if (channels.data.channels.length === 0) {
    return (
      <EmptyState
        title="No channels yet"
        description="Create a channel to organize notifications."
        action={
          <Button variant="secondary" size="sm" onClick={() => navigateToRoute('channels')}>
            Go to channels
          </Button>
        }
      />
    );
  }

  return (
    <ul className="-mx-4 divide-y divide-hairline border-y border-hairline">
      {channels.data.channels.map((channel) => (
        <li key={channel.id}>
          <button
            type="button"
            onClick={() => onSelect({ id: channel.id, name: channel.name })}
            className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left active:bg-tint"
          >
            <span className="truncate text-[15px] font-semibold text-ink">{channel.name}</span>
            <div className="flex shrink-0 items-center gap-2">
              <span className="text-[14px] text-ink-secondary tabular-nums">
                {channel.notificationCount}
              </span>
              <CaretRightIcon size={15} className="text-ink-tertiary" />
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function NotificationsView() {
  const [grouping, setGrouping] = useState<Grouping>('all');
  const [selected, setSelected] = useState<SelectedChannel | null>(null);
  const allPaged = usePagedNotifications(null);
  const channels = useChannels();

  const byChannel = grouping === 'channels';
  const refresh = byChannel ? channels.reload : allPaged.refresh;
  const refreshing = byChannel ? channels.loading : allPaged.loading;

  const toggleGrouping = () => {
    setGrouping(byChannel ? 'all' : 'channels');
    setSelected(null);
  };

  if (byChannel && selected !== null) {
    return <ChannelNotifications channel={selected} onBack={() => setSelected(null)} />;
  }

  return (
    <Screen
      gap={4}
      onRefresh={refresh}
      refreshBusy={refreshing}
      header={
        <div className="flex min-h-11 items-center justify-between gap-2">
          <h1 className="text-[22px] leading-none font-bold tracking-tight text-ink">
            Notifications
          </h1>
          <div className="-mr-2.5 flex items-center">
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              aria-label="Group by channel"
              aria-pressed={byChannel}
              onClick={toggleGrouping}
            >
              <SquareStackIcon size={20} filled={byChannel} />
            </Button>
          </div>
        </div>
      }
    >
      <PushBanner />
      {byChannel ? (
        <ChannelGroups channels={channels} onSelect={setSelected} />
      ) : (
        <NotificationItems paged={allPaged} showChannel />
      )}
    </Screen>
  );
}
