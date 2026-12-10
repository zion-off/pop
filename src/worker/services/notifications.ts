import { LIMITS } from '../../shared/limits.ts';
import type {
  MessagePage,
  MessageQuery,
  NotificationPage,
  StoredNotification,
} from '../../shared/schemas.ts';
import { HttpError } from '../errors.ts';
import type { AuthenticatedKey } from '../repositories/apiKeys.ts';
import type { ChannelRef } from '../repositories/channels.ts';
import type { NotificationQuery, NotificationRepository } from '../repositories/notifications.ts';
import type { SettingsRepository } from '../repositories/settings.ts';
import type { PushPayload } from '../../shared/push.ts';
import type { MessageBroadcaster } from './hub.ts';
import type { PushSender } from './push.ts';

export type SendInput = { title: string | undefined; message: string };
export type SendResult = { id: number; delivered: number };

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

  async send(channel: AuthenticatedKey, input: SendInput): Promise<SendResult> {
    return this.publish(channel, input, channel.pushEnabled ? null : 'channel push is off');
  }

  // The person writing in the app is the one a push would alert, so it never pushes.
  async sendFromApp(channelId: string, input: SendInput): Promise<SendResult> {
    const channel = await this.channels.findRef(channelId);
    if (channel === null) throw new HttpError(404, 'Channel not found');
    return this.publish(channel, input, 'sent from the app');
  }

  // `skipPushReason` is null when the message should be pushed.
  private async publish(
    channel: ChannelRef,
    input: SendInput,
    skipPushReason: string | null,
  ): Promise<SendResult> {
    const title = input.title ?? channel.channelName;
    const createdAt = Date.now();
    const id = await this.notifications.insert({
      channelId: channel.channelId,
      title,
      message: input.message,
      createdAt,
    });
    if (id === null) throw new HttpError(404, 'Channel not found');
    const [delivered] = await Promise.all([
      this.deliverPush(
        { title, message: input.message, channel: channel.channelName, notificationId: id },
        skipPushReason,
      ),
      this.broadcaster.broadcast(channel.channelId, {
        id,
        channelId: channel.channelId,
        channelName: channel.channelName,
        title,
        message: input.message,
        createdAt,
      }),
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

  private async deliverPush(payload: PushPayload, skipReason: string | null): Promise<number> {
    if (skipReason !== null) {
      console.log('push skipped', { channel: payload.channel, reason: skipReason });
      return 0;
    }
    return this.sender.send(payload);
  }
}
