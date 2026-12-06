import { useState } from 'react';
import { api } from '../api.ts';
import type { PagedNotifications } from '../hooks.ts';
import { useResource, usePagedNotifications, useAction, useRefreshTriggers } from '../hooks.ts';
import { formatTime, pluralize } from '../lib/format.ts';
import { ErrorText, LoadFailure } from './ui.tsx';

const GROUPINGS = ['all', 'channels'] as const;
type Grouping = (typeof GROUPINGS)[number];

const GROUPING_LABELS: Record<Grouping, string> = {
  all: 'All',
  channels: 'By channel',
};

type SelectedChannel = { id: string; name: string };

function NotificationItems({
  paged,
  showChannel,
}: {
  paged: PagedNotifications;
  showChannel: boolean;
}) {
  const action = useAction();

  if (paged.error !== null && paged.items.length === 0) {
    return <LoadFailure error={paged.error} onRetry={paged.refresh} />;
  }
  if (!paged.loading && paged.items.length === 0) return <p>No notifications.</p>;

  return (
    <>
      <ErrorText message={paged.error ?? action.error} />
      <ul>
        {paged.items.map((item) => (
          <li key={item.id}>
            <strong>{item.title}</strong>
            <p>{item.message}</p>
            <small>
              {showChannel ? `${item.channelName} · ` : ''}
              {formatTime(item.createdAt)}
            </small>{' '}
            <button
              type="button"
              disabled={action.pending}
              onClick={() => void action.run(() => paged.remove(item.id))}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
      {paged.loading && <p>Loading…</p>}
      {paged.hasMore && !paged.loading && (
        <button type="button" onClick={paged.loadMore}>
          Load more
        </button>
      )}
    </>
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

  const clear = () => {
    if (!window.confirm(`Delete every notification in ${channel.name}?`)) return;
    void action.run(async () => {
      await api.clearChannel(channel.id);
      paged.refresh();
    });
  };

  return (
    <div>
      <button type="button" onClick={onBack}>
        ← Channels
      </button>
      <h3>{channel.name}</h3>
      <button type="button" onClick={clear} disabled={action.pending || paged.items.length === 0}>
        Clear all
      </button>
      <ErrorText message={action.error} />
      <NotificationItems paged={paged} showChannel={false} />
    </div>
  );
}

function ChannelGroups({ onSelect }: { onSelect: (channel: SelectedChannel) => void }) {
  const channels = useResource(api.channels);
  useRefreshTriggers(channels.reload);

  if (channels.error !== null && channels.data === null) {
    return <LoadFailure error={channels.error} onRetry={channels.reload} />;
  }
  if (channels.data === null) return <p>Loading…</p>;
  if (channels.data.channels.length === 0) {
    return <p>No channels yet. Create one in Channels.</p>;
  }

  return (
    <ul>
      {channels.data.channels.map((channel) => (
        <li key={channel.id}>
          <button type="button" onClick={() => onSelect({ id: channel.id, name: channel.name })}>
            {channel.name} ({pluralize(channel.notificationCount, 'notification')})
          </button>
        </li>
      ))}
    </ul>
  );
}

function AllNotifications() {
  const paged = usePagedNotifications(null);
  return (
    <div>
      <button type="button" onClick={paged.refresh} disabled={paged.loading}>
        Refresh
      </button>
      <NotificationItems paged={paged} showChannel />
    </div>
  );
}

export function NotificationsView() {
  const [grouping, setGrouping] = useState<Grouping>('all');
  const [selected, setSelected] = useState<SelectedChannel | null>(null);

  return (
    <div>
      <div role="group" aria-label="Group notifications">
        {GROUPINGS.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={grouping === option}
            onClick={() => {
              setGrouping(option);
              setSelected(null);
            }}
          >
            {GROUPING_LABELS[option]}
          </button>
        ))}
      </div>
      {grouping === 'all' && <AllNotifications />}
      {grouping === 'channels' &&
        (selected === null ? (
          <ChannelGroups onSelect={setSelected} />
        ) : (
          <ChannelNotifications channel={selected} onBack={() => setSelected(null)} />
        ))}
    </div>
  );
}
