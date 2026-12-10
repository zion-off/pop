import { UsageError } from './errors.ts';
import { getKey } from './keystore.ts';
import { normalizeServerUrl, SettingsFile } from './settings.ts';

export const DEFAULT_CHANNEL = 'default';

export const NO_SERVER_URL = 'no server URL configured; run `pop config url <URL>` or set POP_URL';

export const channelName = (flag?: string) => flag || process.env.POP_CHANNEL || DEFAULT_CHANNEL;

function configuredUrl(env: NodeJS.ProcessEnv, settings: SettingsFile): string | undefined {
  return env.POP_URL?.trim() || settings.read().url;
}

export function hasServerUrl(
  env: NodeJS.ProcessEnv = process.env,
  settings: SettingsFile = new SettingsFile(),
): boolean {
  return configuredUrl(env, settings) !== undefined;
}

export function serverUrl(
  env: NodeJS.ProcessEnv = process.env,
  settings: SettingsFile = new SettingsFile(),
): string {
  const url = configuredUrl(env, settings);
  if (url === undefined) throw new UsageError(NO_SERVER_URL);
  return normalizeServerUrl(url);
}

export function resolveKey(channel: string): string {
  const key = process.env.POP_KEY?.trim() || getKey(channel);
  if (!key) {
    throw new UsageError(
      `no API key for channel '${channel}'; run \`pop login ${channel}\` or set POP_KEY`,
    );
  }
  return key;
}
