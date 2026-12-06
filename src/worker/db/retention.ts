import { MS_PER_DAY } from '../../shared/limits.ts';

// A notification is expired once it is older than its channel's retention, or
// the default retention when the channel has none. Expects the aliases `n` for
// notifications and `c` for channels. The arguments are the numbered
// placeholders that hold the current time and the default retention.
export function notExpired(now: string, defaultDays: string): string {
  return `n.created_at >= ${now} - COALESCE(c.retention_days, ${defaultDays}) * ${MS_PER_DAY}`;
}
