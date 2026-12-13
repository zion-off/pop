import { askAction, tapLink } from '../../shared/ask.ts';
import { LIMITS } from '../../shared/limits.ts';
import type {
  MessagePage,
  MessageQuery,
  NotificationPage,
  SendBody,
  StoredNotification,
} from '../../shared/schemas.ts';
import { HttpError } from '../errors.ts';
import type { AuthenticatedKey } from '../repositories/apiKeys.ts';
import type { ChannelRef } from '../repositories/channels.ts';
import type {
  NewNotification,
  NotificationQuery,
  NotificationRepository,
} from '../repositories/notifications.ts';
import type { SettingsRepository } from '../repositories/settings.ts';
import type { PushPayload } from '../../shared/push.ts';
import type { MessageBroadcaster } from './hub.ts';
import type { PushSender } from './push.ts';

export type SendResult = { id: number; delivered: number };

// Whether a message is pushed, and to whom: every device, or every device but one.
type PushPolicy = { kind: 'skip'; reason: string } | { kind: 'send'; exceptEndpoint?: string };

// The channel setting wins: a request can opt out of push (push: false) but never force it on.
function pushPolicy(
  pushEnabled: boolean,
  { requested, exceptEndpoint }: { requested?: boolean; exceptEndpoint?: string } = {},
): PushPolicy {
  if (!pushEnabled) return { kind: 'skip', reason: 'channel push is off' };
  if (requested === false) return { kind: 'skip', reason: 'push skipped by sender' };
  return { kind: 'send', exceptEndpoint };
}

// What a push says about a stored notification. A missing link is left out rather than sent as null.
function pushPayloadFor(notification: StoredNotification): PushPayload {
  const url = tapLink(notification);
  return {
    title: notification.title,
    message: notification.message,
    channel: notification.channelName,
    channelId: notification.channelId,
    notificationId: notification.id,
    ...(url === null ? {} : { url }),
  };
}

function sentMessage(channel: ChannelRef, input: SendBody, now: number): NewNotification {
  return {
    channelId: channel.channelId,
    title: input.title ?? channel.channelName,
    message: input.message,
    url: input.url ?? null,
    replyTo: input.replyTo ?? null,
    action: input.ask === undefined ? null : askAction(input.ask, now),
    createdAt: now,
  };
}

export interface ChannelDirectory {
  findRef(id: string): Promise<ChannelRef | null>;
}

export class NotificationService {
  private readonly notifications: NotificationRepository;
  private readonly settings: SettingsRepository;
  private readonly sender: PushSender;
  private readonly broadcaster: MessageBroadcaster;
  private readonly channels: ChannelDirectory;

  constructor(
    notifications: NotificationRepository,
    settings: SettingsRepository,
    sender: PushSender,
    broadcaster: MessageBroadcaster,
    channels: ChannelDirectory,
  ) {
    this.notifications = notifications;
    this.settings = settings;
    this.sender = sender;
    this.broadcaster = broadcaster;
    this.channels = channels;
  }

  async send(channel: AuthenticatedKey, input: SendBody): Promise<SendResult> {
    return this.publish(channel, input, pushPolicy(channel.pushEnabled, { requested: input.push }));
  }

  // Pushes to every device but the sender's own, which is already showing the message.
  async sendFromApp(
    channelId: string,
    input: SendBody,
    senderEndpoint?: string,
  ): Promise<SendResult> {
    const channel = await this.channels.findRef(channelId);
    if (channel === null) throw new HttpError(404, 'Channel not found');
    return this.publish(
      channel,
      input,
      pushPolicy(channel.pushEnabled, { requested: input.push, exceptEndpoint: senderEndpoint }),
    );
  }

  private async publish(
    channel: ChannelRef,
    input: SendBody,
    policy: PushPolicy,
  ): Promise<SendResult> {
    const fields = sentMessage(channel, input, Date.now());
    const id = await this.notifications.insert(fields);
    if (id === null) throw new HttpError(404, 'Channel not found');
    const stored: StoredNotification = { id, channelName: channel.channelName, ...fields };
    const [delivered] = await Promise.all([
      this.deliverPush(pushPayloadFor(stored), policy),
      this.broadcaster.broadcast(channel.channelId, stored),
    ]);
    return { id, delivered };
  }

  async page(channelId: string | null, before: number | null): Promise<NotificationPage> {
    const { items, next } = await this.window({
      channelId,
      before,
      after: null,
      limit: LIMITS.pageSize,
    });
    return { items, nextBefore: next };
  }

  // Newest first when paging back with `before` (or from the latest message),
  // oldest first when paging forward with `after`. `next` continues in the same
  // direction and is null on the last page.
  async messages(channel: AuthenticatedKey, query: MessageQuery): Promise<MessagePage> {
    const page = await this.window({
      channelId: channel.channelId,
      before: query.before ?? null,
      after: query.after ?? null,
      limit: query.limit,
    });
    console.log('messages read', {
      channel: channel.channelName,
      keyId: channel.keyId,
      direction: query.after === undefined ? 'before' : 'after',
      returned: page.items.length,
    });
    return page;
  }

  private async window(
    query: Pick<NotificationQuery, 'channelId' | 'before' | 'after' | 'limit'>,
  ): Promise<MessagePage> {
    const rows = await this.notifications.page({
      ...query,
      now: Date.now(),
      defaultRetentionDays: await this.settings.getDefaultRetentionDays(),
    });
    const items = rows.slice(0, query.limit);
    const last = items.at(-1);
    return { items, next: rows.length > query.limit && last !== undefined ? last.id : null };
  }

  async get(id: number): Promise<StoredNotification> {
    const notification = await this.notifications.find(
      id,
      Date.now(),
      await this.settings.getDefaultRetentionDays(),
    );
    if (notification === null) throw new HttpError(404, 'Notification not found');
    return notification;
  }

  async remove(id: number): Promise<void> {
    if (!(await this.notifications.delete(id))) throw new HttpError(404, 'Notification not found');
  }

  async clearChannel(channelId: string): Promise<void> {
    await this.notifications.clearChannel(channelId);
  }

  private async deliverPush(payload: PushPayload, policy: PushPolicy): Promise<number> {
    if (policy.kind === 'skip') {
      console.log('push skipped', { channel: payload.channel, reason: policy.reason });
      return 0;
    }
    return this.sender.send(payload, { except: policy.exceptEndpoint });
  }
}
