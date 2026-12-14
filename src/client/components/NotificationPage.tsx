import { useEffect, useMemo } from 'react';
import { api } from '../api.ts';
import {
  closeNotification,
  createResourceLoader,
  deleteNotification,
  useResource,
  type Resource,
} from '../hooks.ts';
import { formatTime } from '../lib/format.ts';
import { dismissFromTray } from '../lib/tray.ts';
import { isAsk, replyTitle } from '../../shared/ask.ts';
import type { NotificationResponse, StoredNotification } from '../../shared/schemas.ts';
import { AskCard } from './AskCard.tsx';
import { ChannelSend, ChannelSendSkeleton } from './ChannelSend.tsx';
import { CopyButton } from './CopyButton.tsx';
import { LinkIcon, TrashIcon } from './icons.tsx';
import { ExternalLink, LinkedText } from './LinkedText.tsx';
import { Screen } from './Screen.tsx';
import {
  Button,
  EmptyState,
  LoadFailure,
  CONTENT_MAX_WIDTH,
  SkeletonBar,
  SubpageHeader,
  useConfirm,
} from './ui.tsx';

const NOT_FOUND = 404;

// Mirrors NotificationBody: each bar sits in a box the height of its line of text (a 25px title,
// a 22.5px message line and an 18px time). Most messages are one line, so it shows one.
function NotificationSkeleton() {
  return (
    <>
      <div className={CONTENT_MAX_WIDTH}>
        <div role="status" aria-label="Loading notification" className="grid gap-2">
          <div className="flex h-[25px] items-center">
            <SkeletonBar width="55%" height={18} />
          </div>
          <div className="flex h-[22.5px] items-center">
            <SkeletonBar width="80%" height={14} />
          </div>
          <div className="flex h-[18px] items-center">
            <SkeletonBar width="35%" height={11} />
          </div>
        </div>
      </div>
      <ChannelSendSkeleton prefilledTitle />
    </>
  );
}

// The link the sender attached, shown without its scheme.
function NotificationLink({ url }: { url: string }) {
  return (
    <ExternalLink href={url} className="flex min-w-0 items-center gap-1.5 text-[15px]">
      <LinkIcon size={18} className="shrink-0" />
      <span className="truncate">{url.replace(/^https?:\/\//, '')}</span>
    </ExternalLink>
  );
}

function NotificationBody({ notification }: { notification: StoredNotification }) {
  return (
    <article className="grid gap-2">
      <h1 className="text-[20px] leading-tight font-bold tracking-tight break-words text-ink">
        {notification.title}
      </h1>
      <p className="text-[15px] whitespace-pre-wrap break-words text-ink-secondary">
        <LinkedText text={notification.message} />
      </p>
      {notification.url !== null && <NotificationLink url={notification.url} />}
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
  resource: Resource<NotificationResponse>;
  view: NotificationResponse | null;
  onBack: () => void;
};

// An ask is answered on its card. Anything else gets a form to reply in its channel.
function ReplyOrAnswer({ view, onStale }: { view: NotificationResponse; onStale: () => void }) {
  const { notification, answer } = view;
  if (isAsk(notification)) {
    return (
      <AskCard
        askId={notification.id}
        ask={notification.action}
        answer={answer}
        onStale={onStale}
      />
    );
  }
  return (
    <ChannelSend
      channelId={notification.channelId}
      initialTitle={replyTitle(notification.title)}
      replyTo={notification.id}
    />
  );
}

// A refresh keeps the loaded notification on screen, so a half-written reply survives it.
function NotificationContent({ resource, view, onBack }: ContentProps) {
  if (resource.errorStatus === NOT_FOUND) return <NotFound onBack={onBack} />;
  if (view !== null) {
    return (
      <>
        <div className={CONTENT_MAX_WIDTH}>
          <NotificationBody notification={view.notification} />
        </div>
        <ReplyOrAnswer view={view} onStale={resource.reload} />
      </>
    );
  }
  if (resource.error !== null) {
    return <LoadFailure error={resource.error} onRetry={resource.reload} />;
  }
  return <NotificationSkeleton />;
}

// The channel's name once loaded, a skeleton bar on the first load, and a plain label once it
// has failed. A retry keeps the label, since the body keeps showing the failure until it works.
function headerTitle(
  resource: Resource<NotificationResponse>,
  notification: StoredNotification | null,
): string | null {
  if (notification !== null) return notification.channelName;
  return resource.error === null ? null : 'Notification';
}

type ActionsProps = { notification: StoredNotification | null; onDelete: () => void };

// Disabled until the notification has loaded.
function NotificationActions({ notification, onDelete }: ActionsProps) {
  return (
    <div className="flex items-center gap-2">
      <CopyButton
        label="Copy message"
        text={notification?.message ?? ''}
        disabled={notification === null}
      />
      <Button
        variant="ghost"
        iconOnly
        aria-label="Delete notification"
        disabled={notification === null}
        onClick={onDelete}
      >
        <TrashIcon size={20} />
      </Button>
    </div>
  );
}

// One notification, opened from the list or the lock screen, with a form to reply or answer.
export function NotificationPage({ id }: { id: number }) {
  const loader = useMemo(() => createResourceLoader(() => api.notification(id)), [id]);
  const resource = useResource(loader);
  // A notification deleted elsewhere stays in the resource after the failed reload.
  const view = resource.errorStatus === NOT_FOUND ? null : resource.data;
  const notification = view?.notification ?? null;
  const confirm = useConfirm();

  // Once it is open here, its system notification has been seen.
  useEffect(() => {
    void dismissFromTray(id);
  }, [id]);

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
          title={headerTitle(resource, notification)}
          backLabel="Back to notifications"
          onBack={closeNotification}
          action={<NotificationActions notification={notification} onDelete={remove} />}
        />
      }
    >
      {confirm.dialog}
      <NotificationContent resource={resource} view={view} onBack={closeNotification} />
    </Screen>
  );
}
