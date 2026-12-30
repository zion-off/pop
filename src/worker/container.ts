import type { VapidKeys } from '@block65/webcrypto-web-push';
import type { Bindings } from './env.ts';
import { resolveConfig, type Config } from './env.ts';
import { ApiKeyRepository } from './repositories/apiKeys.ts';
import { ChallengeRepository } from './repositories/challenges.ts';
import { ChannelRepository } from './repositories/channels.ts';
import { CredentialRepository } from './repositories/credentials.ts';
import { NotificationRepository } from './repositories/notifications.ts';
import { SessionRepository } from './repositories/sessions.ts';
import { SettingsRepository } from './repositories/settings.ts';
import { SubscriptionRepository } from './repositories/subscriptions.ts';
import { ApiKeyService } from './services/apiKeys.ts';
import { AskService } from './services/asks.ts';
import { AuthService } from './services/auth.ts';
import { ChannelService } from './services/channels.ts';
import { ChannelHubClient, type ListenerGateway } from './services/hub.ts';
import { NotificationService } from './services/notifications.ts';
import { WebPushSender, type PushSender } from './services/push.ts';
import { RetentionService } from './services/retention.ts';
import { SessionService } from './services/sessions.ts';
import { SetupGate } from './services/setupGate.ts';
import { WebAuthnService } from './services/webauthn.ts';

export type Container = {
  config: Config;
  auth: AuthService;
  sessions: SessionService;
  apiKeys: ApiKeyService;
  channels: ChannelService;
  notifications: NotificationService;
  asks: AskService;
  listeners: ListenerGateway;
  pushSender: PushSender;
  retention: RetentionService;
  settings: SettingsRepository;
  subscriptions: SubscriptionRepository;
};

export function createContainer(env: Bindings, requestUrl: string): Container {
  const config = resolveConfig(env, requestUrl);
  const db = env.DB;

  const credentials = new CredentialRepository(db);
  const challenges = new ChallengeRepository(db);
  const sessionRepository = new SessionRepository(db);
  const channelRepository = new ChannelRepository(db);
  const apiKeyRepository = new ApiKeyRepository(db);
  const notificationRepository = new NotificationRepository(db);
  const subscriptions = new SubscriptionRepository(db);
  const settings = new SettingsRepository(db);

  const vapid: VapidKeys = {
    subject: config.VAPID_SUBJECT,
    publicKey: config.VAPID_PUBLIC_KEY,
    privateKey: config.VAPID_PRIVATE_KEY,
  };
  const pushSender = new WebPushSender(subscriptions, vapid, config.ORIGIN);
  const hub = new ChannelHubClient(env.HUB);

  const sessions = new SessionService(sessionRepository);
  const webauthn = new WebAuthnService(config, credentials, challenges);
  const apiKeys = new ApiKeyService(apiKeyRepository, hub);

  return {
    config,
    sessions,
    apiKeys,
    pushSender,
    listeners: hub,
    settings,
    subscriptions,
    auth: new AuthService(webauthn, new SetupGate(config.SETUP_TOKEN), sessions, credentials),
    channels: new ChannelService(channelRepository, apiKeys, settings, hub),
    notifications: new NotificationService(
      notificationRepository,
      settings,
      pushSender,
      hub,
      channelRepository,
    ),
    asks: new AskService(notificationRepository, settings, hub),
    retention: createRetentionService(db),
  };
}

export function createRetentionService(db: D1Database): RetentionService {
  return new RetentionService(
    new NotificationRepository(db),
    new SettingsRepository(db),
    new SessionRepository(db),
    new ChallengeRepository(db),
  );
}
