export const LIMITS = {
  channelName: 50,
  title: 200,
  message: 4000,
  // Kept short because the link rides in the push, so a long one leaves less room for the message.
  url: 500,
  askOptions: 4,
  askOption: 40,
  askLabel: 60,
  // The longest an ask can stay open with a timeout. Without one it stays open until it is answered.
  maxAskSeconds: 7 * 24 * 60 * 60,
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

export const MS_PER_SECOND = 1000;
export const MS_PER_DAY = 86_400_000;
