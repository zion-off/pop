import { useMemo } from 'react';
import { TrashIcon } from '@phosphor-icons/react';
import { api } from '../api.ts';
import {
  closeNotification,
  createResourceLoader,
  deleteNotification,
  useResource,
  type Resource,
} from '../hooks.ts';
import { formatTime } from '../lib/format.ts';
import { LIMITS } from '../../shared/limits.ts';
import type { StoredNotification } from '../../shared/schemas.ts';
import { ChannelSend } from './ChannelSend.tsx';
import { Screen } from './Screen.tsx';
import { Button, EmptyState, LoadFailure, SkeletonBar, SubpageHeader, useConfirm } from './ui.tsx';

const NOT_FOUND = 404;
const REPLY_PREFIX = 'Reply to: ';

// Cut by character so an emoji is never split, and kept within the title limit.
function replyTitle(title: string): string {
  return Array.from(`${REPLY_PREFIX}${title}`).slice(0, LIMITS.title).join('');
}

function NotificationSkeleton() {
  return (
    <div role="status" aria-label="Loading notification" className="grid gap-2">
      <SkeletonBar width="55%" height={18} />
      <SkeletonBar width="92%" height={14} />
      <SkeletonBar width="70%" height={14} />
      <SkeletonBar width="35%" height={11} />
    </div>
  );
}

function NotificationBody({ notification }: { notification: StoredNotification }) {
  return (
    <article className="grid gap-2">
      <h1 className="text-[20px] leading-tight font-bold tracking-tight break-words text-ink">
        {notification.title}
      </h1>
      <p className="text-[15px] whitespace-pre-wrap break-words text-ink-secondary">
        {notification.message}
      </p>
      <time className="text-[12px] text-ink-tertiary">
        {notification.channelName} · {formatTime(notification.createdAt)}
      </time>
    </article>
  );
}

function NotFound({ onBack }: { onBack: () => void }) {
  return (
    <EmptyState
      title="Notification not found"
      description="It may have been deleted or passed its channel’s retention."
      action={
        <Button variant="secondary" onClick={onBack}>
          Go to notifications
        </Button>
      }
    />
  );
}

type ContentProps = {
  resource: Resource<StoredNotification>;
  notification: StoredNotification | null;
  onBack: () => void;
};

// A refresh keeps the loaded notification on screen, so a half-written reply survives it.
function NotificationContent({ resource, notification, onBack }: ContentProps) {
  if (resource.errorStatus === NOT_FOUND) return <NotFound onBack={onBack} />;
  if (notification !== null) {
    return (
      <>
        <NotificationBody notification={notification} />
        <ChannelSend
          channelId={notification.channelId}
          initialTitle={replyTitle(notification.title)}
        />
      </>
    );
  }
  if (resource.error !== null) {
    return <LoadFailure error={resource.error} onRetry={resource.reload} />;
  }
  return <NotificationSkeleton />;
}

// One notification, opened from the list or the lock screen, with a form to reply in its channel.
export function NotificationPage({ id }: { id: number }) {
  const loader = useMemo(() => createResourceLoader(() => api.notification(id)), [id]);
  const resource = useResource(loader);
  // A notification deleted elsewhere stays in the resource after the failed reload.
  const notification = resource.errorStatus === NOT_FOUND ? null : resource.data;
  const confirm = useConfirm();

  const remove = () =>
    confirm.ask({
      title: 'Delete this notification?',
      description: 'This cannot be undone.',
      confirmLabel: 'Delete',
      onConfirm: async () => {
        await deleteNotification(id);
        closeNotification();
      },
    });

  return (
    <Screen
      gap={6}
      onRefresh={resource.reload}
      refreshBusy={resource.loading}
      header={
        <SubpageHeader
          title={notification?.channelName ?? 'Notification'}
          backLabel="Back to notifications"
          onBack={closeNotification}
          action={
            <Button
              variant="ghost"
              iconOnly
              aria-label="Delete notification"
              disabled={notification === null}
              onClick={remove}
            >
              <TrashIcon size={20} />
            </Button>
          }
        />
      }
    >
      {confirm.dialog}
      <NotificationContent
        resource={resource}
        notification={notification}
        onBack={closeNotification}
      />
    </Screen>
  );
}
