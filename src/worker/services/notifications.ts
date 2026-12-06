import { LIMITS } from '../../shared/limits.ts';
import type { NotificationPage } from '../../shared/schemas.ts';
import { HttpError } from '../errors.ts';
import type { AuthenticatedKey } from '../repositories/apiKeys.ts';
import type { NotificationRepository } from '../repositories/notifications.ts';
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
    const rows = await this.notifications.page({
      channelId,
      before,
      limit: LIMITS.pageSize,
      now: Date.now(),
      defaultRetentionDays: await this.settings.getDefaultRetentionDays(),
    });
    const items = rows.slice(0, LIMITS.pageSize);
    const last = items.at(-1);
    return {
      items,
      nextBefore: rows.length > LIMITS.pageSize && last !== undefined ? last.id : null,
    };
  }

  async remove(id: number): Promise<void> {
    if (!(await this.notifications.delete(id))) throw new HttpError(404, 'Notification not found');
  }

  async clearChannel(channelId: string): Promise<void> {
    await this.notifications.clearChannel(channelId);
  }
}
