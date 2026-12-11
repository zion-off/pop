export const LIMITS = {
  channelName: 50,
  title: 200,
  message: 4000,
  // Kept short because the link rides in the push, so a long one leaves less room for the message.
  url: 500,
  maxRetentionDays: 3650,
  maxChannels: 50,
  maxActiveKeysPerChannel: 10,
  maxListenersPerKey: 10,
  pageSize: 30,
  maxMessagePage: 100,
  pushTitle: 100,
  pushMessage: 700,
} as const;

export const DEFAULT_RETENTION_DAYS = 30;

export const MS_PER_DAY = 86_400_000;
