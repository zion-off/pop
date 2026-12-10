import { UsageError } from './errors.ts';
import { getKey } from './keystore.ts';

export const DEFAULT_URL = 'https://pop.zzzzion.com';
export const DEFAULT_CHANNEL = 'default';

export const channelName = (flag?: string) => flag || process.env.POP_CHANNEL || DEFAULT_CHANNEL;

export const serverUrl = () => (process.env.POP_URL || DEFAULT_URL).replace(/\/+$/, '');

export function resolveKey(channel: string): string {
  const key = process.env.POP_KEY?.trim() || getKey(channel);
  if (!key) {
    throw new UsageError(
      `no API key for channel '${channel}'; run \`pop login ${channel}\` or set POP_KEY`,
    );
  }
  return key;
}
