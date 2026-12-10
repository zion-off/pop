import { LIMITS } from '../../shared/limits.ts';
import type { MessagePage, MessageQuery, NotificationPage } from '../../shared/schemas.ts';
import { HttpError } from '../errors.ts';
import type { AuthenticatedKey } from '../repositories/apiKeys.ts';
import type { NotificationQuery, NotificationRepository } from '../repositories/notifications.ts';
import type { SettingsRepository } from '../repositories/settings.ts';
import type { PushSender } from './push.ts';

export type SendInput = { title: string | undefined; message: string };
export type SendResult = { id: number; delivered: number };

export class NotificationService {
  private readonly notifications: NotificationRepository;
  private readonly settings: SettingsRepository;
  private readonly sender: PushSender;

  constructor(
    notifications: NotificationRepository,
    settings: SettingsRepository,
    sender: PushSender,
  ) {
    this.notifications = notifications;
    this.settings = settings;
    this.sender = sender;
  }

  async send(channel: AuthenticatedKey, input: SendInput): Promise<SendResult> {
    const title = input.title ?? channel.channelName;
    const id = await this.notifications.insert({
      channelId: channel.channelId,
      title,
      message: input.message,
      createdAt: Date.now(),
    });
    const delivered = await this.sender.send({
      title,
      message: input.message,
      channel: channel.channelName,
    });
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

  async remove(id: number): Promise<void> {
    if (!(await this.notifications.delete(id))) throw new HttpError(404, 'Notification not found');
  }

  async clearChannel(channelId: string): Promise<void> {
    await this.notifications.clearChannel(channelId);
  }
}
