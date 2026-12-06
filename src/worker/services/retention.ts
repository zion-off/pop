import type { ChallengeRepository } from '../repositories/challenges.ts';
import type { NotificationRepository } from '../repositories/notifications.ts';
import type { SessionRepository } from '../repositories/sessions.ts';
import type { SettingsRepository } from '../repositories/settings.ts';

export class RetentionService {
  private readonly notifications: NotificationRepository;
  private readonly settings: SettingsRepository;
  private readonly sessions: SessionRepository;
  private readonly challenges: ChallengeRepository;

  constructor(
    notifications: NotificationRepository,
    settings: SettingsRepository,
    sessions: SessionRepository,
    challenges: ChallengeRepository,
  ) {
    this.notifications = notifications;
    this.settings = settings;
    this.sessions = sessions;
    this.challenges = challenges;
  }

  async purgeExpired(now: number): Promise<void> {
    const defaultDays = await this.settings.getDefaultRetentionDays();
    await Promise.all([
      this.notifications.deleteExpired(now, defaultDays),
      this.sessions.deleteExpired(now),
      this.challenges.deleteExpired(now),
    ]);
  }
}
