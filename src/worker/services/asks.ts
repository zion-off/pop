import { answerFields, answerProblem, isAnswered, isAsk, isClosed } from '../../shared/ask.ts';
import type { AnswerBody, StoredNotification } from '../../shared/schemas.ts';
import { HttpError } from '../errors.ts';
import type { NotificationRepository } from '../repositories/notifications.ts';
import type { SettingsRepository } from '../repositories/settings.ts';
import type { MessageBroadcaster } from './hub.ts';

const ALREADY_ANSWERED = 'This ask has already been answered';
const NOT_FOUND = 'Notification not found';

// Answers asks from the app. Answers are not pushed: the device that sent one has seen it, and
// the waiting CLI reads it from the channel's stream.
export class AskService {
  private readonly notifications: NotificationRepository;
  private readonly settings: SettingsRepository;
  private readonly broadcaster: MessageBroadcaster;

  constructor(
    notifications: NotificationRepository,
    settings: SettingsRepository,
    broadcaster: MessageBroadcaster,
  ) {
    this.notifications = notifications;
    this.settings = settings;
    this.broadcaster = broadcaster;
  }

  // The answer to a notification that is an ask, or null for anything else or an open ask.
  async answerTo(notification: StoredNotification): Promise<StoredNotification | null> {
    if (!isAsk(notification)) return null;
    return this.notifications.findAnswer(
      notification.id,
      Date.now(),
      await this.settings.getDefaultRetentionDays(),
    );
  }

  async answer(askId: number, input: AnswerBody): Promise<StoredNotification> {
    const ask = await this.find(askId);
    if (ask === null) throw new HttpError(404, NOT_FOUND);
    if (!isAsk(ask)) throw new HttpError(400, 'Only an ask can be answered');
    if (isAnswered(ask.action)) throw new HttpError(409, ALREADY_ANSWERED);
    const now = Date.now();
    if (isClosed(ask.action, now)) throw new HttpError(410, 'This ask is closed');
    const problem = answerProblem(ask.action, input);
    if (problem !== null) throw new HttpError(400, problem);

    const fields = answerFields(ask, input, now);
    const id = await this.notifications.insertAnswer(fields);
    if (id === null) {
      // Deleted or answered since it was read above.
      throw (await this.find(askId)) === null
        ? new HttpError(404, NOT_FOUND)
        : new HttpError(409, ALREADY_ANSWERED);
    }
    const answer: StoredNotification = { id, channelName: ask.channelName, ...fields };
    await this.broadcaster.broadcast(answer.channelId, answer);
    return answer;
  }

  private async find(id: number): Promise<StoredNotification | null> {
    return this.notifications.find(id, Date.now(), await this.settings.getDefaultRetentionDays());
  }
}
