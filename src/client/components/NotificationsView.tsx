import { useEffect, useRef, useState } from 'react';
import { GlassSuspend } from '@/components/liquid-glass/glass-layer';
import type { PagedNotifications } from '../hooks.ts';
import {
  channelsLoader,
  clearChannelNotifications,
  deleteNotification,
  navigateToRoute,
  openNotificationFromList,
  useAction,
  usePagedNotifications,
  useRefreshTriggers,
  useResource,
} from '../hooks.ts';
import { formatTime } from '../lib/format.ts';
import { PushBanner } from './PushBanner.tsx';
import { ChevronRightIcon, SquareStackIcon } from './icons.tsx';
import { Screen } from './Screen.tsx';
import { SwipeableRow } from './SwipeableRow.tsx';
import {
  Button,
  RefreshButton,
  ChannelListSkeleton,
  EmptyState,
  ErrorBanner,
  useConfirm,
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
        {paged.items.map((item) => (
          <SwipeableRow
            key={item.id}
            open={swipedId === item.id}
            disabled={action.pending}
            onOpenChange={(isOpen) => setSwipedId(isOpen ? item.id : null)}
            onDelete={() => {
              void action.run(async () => {
                await deleteNotification(item.id);
                setSwipedId(null);
              });
            }}
          >
            <button
              type="button"
              onClick={() => openNotificationFromList(item.id)}
              className="grid w-full gap-1 px-4 py-3.5 text-left active:bg-tint"
            >
              <div className="grid gap-0.5">
                <span className="text-[15px] font-semibold text-ink">{item.title}</span>
                <p className="line-clamp-2 text-[14px] break-words text-ink-secondary">
                  {item.message}
                </p>
              </div>
              <time className="text-[12px] text-ink-tertiary">
                {showChannel ? `${item.channelName} · ` : ''}
                {formatTime(item.createdAt)}
              </time>
            </button>
          </SwipeableRow>
        ))}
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
  active,
  onBack,
}: {
  channel: SelectedChannel;
  active: boolean;
  onBack: () => void;
}) {
  const paged = usePagedNotifications(channel.id, active);
  const confirm = useConfirm();
  const clearAll = () =>
    confirm.ask({
      title: `Delete every notification in ${channel.name}?`,
      description: 'This cannot be undone.',
      confirmLabel: 'Clear All',
      onConfirm: async () => {
        await clearChannelNotifications(channel.id);
        // Also discards any page request still in flight, which would bring the cleared items back.
        paged.refresh();
      },
    });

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
            <div className="flex items-center gap-2">
              <RefreshButton onClick={paged.refresh} busy={paged.loading} />
              <Button variant="ghost" disabled={paged.items.length === 0} onClick={clearAll}>
                Clear
              </Button>
            </div>
          }
        />
      }
    >
      {confirm.dialog}

      <NotificationItems paged={paged} showChannel={false} />
    </Screen>
  );
}

function useChannels(active: boolean) {
  const channels = useResource(channelsLoader);
  useRefreshTriggers(channels.reload, active);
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
          <Button variant="secondary" onClick={() => navigateToRoute('channels')}>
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
              <ChevronRightIcon size={15} className="text-ink-tertiary" />
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}

function NotificationsHeader({
  byChannel,
  onToggleGrouping,
  onRefresh,
  refreshing,
}: {
  byChannel: boolean;
  onToggleGrouping: () => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-2">
      <h1 className="text-[22px] leading-none font-bold tracking-tight text-ink">Notifications</h1>
      <div className="flex items-center gap-2">
        <RefreshButton onClick={onRefresh} busy={refreshing} />
        <Button
          variant="ghost"
          iconOnly
          aria-label="Group by channel"
          aria-pressed={byChannel}
          onClick={onToggleGrouping}
        >
          <SquareStackIcon size={22} filled={byChannel} />
        </Button>
      </div>
    </div>
  );
}

function AllNotificationsScreen({
  active,
  onToggleGrouping,
}: {
  active: boolean;
  onToggleGrouping: () => void;
}) {
  const paged = usePagedNotifications(null, active);

  return (
    <Screen
      gap={4}
      onRefresh={paged.refresh}
      refreshBusy={paged.loading}
      header={
        <NotificationsHeader
          byChannel={false}
          onToggleGrouping={onToggleGrouping}
          onRefresh={paged.refresh}
          refreshing={paged.loading}
        />
      }
    >
      <PushBanner />
      <NotificationItems paged={paged} showChannel />
    </Screen>
  );
}

function ChannelGroupsScreen({
  active,
  onToggleGrouping,
  onSelect,
}: {
  active: boolean;
  onToggleGrouping: () => void;
  onSelect: (channel: SelectedChannel) => void;
}) {
  const channels = useChannels(active);

  return (
    <Screen
      gap={4}
      onRefresh={channels.reload}
      refreshBusy={channels.loading}
      header={
        <NotificationsHeader
          byChannel
          onToggleGrouping={onToggleGrouping}
          onRefresh={channels.reload}
          refreshing={channels.loading}
        />
      }
    >
      <PushBanner />
      <ChannelGroups channels={channels} onSelect={onSelect} />
    </Screen>
  );
}

export function NotificationsView({ active = true }: { active?: boolean }) {
  const [grouping, setGrouping] = useState<Grouping>('all');
  const [selected, setSelected] = useState<SelectedChannel | null>(null);
  const byChannel = grouping === 'channels';

  const toggleGrouping = () => {
    setGrouping((current) => (current === 'all' ? 'channels' : 'all'));
    setSelected(null);
  };

  return (
    <>
      <GlassSuspend suspended={byChannel}>
        <div className={byChannel ? 'invisible' : undefined} aria-hidden={byChannel || undefined}>
          <AllNotificationsScreen active={active && !byChannel} onToggleGrouping={toggleGrouping} />
        </div>
      </GlassSuspend>
      {byChannel &&
        (selected !== null ? (
          <ChannelNotifications
            channel={selected}
            active={active}
            onBack={() => setSelected(null)}
          />
        ) : (
          <ChannelGroupsScreen
            active={active}
            onToggleGrouping={toggleGrouping}
            onSelect={setSelected}
          />
        ))}
    </>
  );
}
