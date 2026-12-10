import { NO_SERVER_URL, hasServerUrl } from './config.ts';
import { UsageError } from './errors.ts';
import { promptLine } from './prompt.ts';
import { normalizeServerUrl, SettingsFile } from './settings.ts';

export const CONFIG_USAGE = `Usage: pop config [url [URL]]

With no arguments, show the settings. "url" shows the server URL and "url URL" sets it.
POP_URL overrides the stored URL when it is set.
`;

const notice = (text: string) => process.stderr.write(`pop: ${text}\n`);

function warnIfOverridden(): void {
  if (process.env.POP_URL?.trim()) notice('POP_URL is set and overrides the stored URL');
}

export function configure(argv: string[], settings: SettingsFile = new SettingsFile()): void {
  const [name, value, ...extra] = argv;
  if (argv.some((arg) => arg === '-h' || arg === '--help')) {
    process.stdout.write(CONFIG_USAGE);
    return;
  }
  if (name === undefined) {
    process.stdout.write(`url: ${settings.read().url ?? '(not set)'}\n`);
    warnIfOverridden();
    return;
  }
  if (name !== 'url' || extra.length > 0) throw new UsageError('usage: pop config [url [URL]]');
  if (value === undefined) {
    const url = settings.read().url;
    if (url === undefined) throw new UsageError('no server URL stored; run `pop config url <URL>`');
    process.stdout.write(`${url}\n`);
  } else {
    const url = normalizeServerUrl(value);
    settings.setUrl(url);
    notice(`saved server URL ${url} to ${settings.path}`);
  }
  warnIfOverridden();
}

export async function ensureServerUrl(settings: SettingsFile = new SettingsFile()): Promise<void> {
  if (hasServerUrl(process.env, settings)) return;
  if (!process.stdin.isTTY) throw new UsageError(NO_SERVER_URL);
  const answer = await promptLine('Server URL (for example https://pop.example.com): ');
  const url = normalizeServerUrl(answer);
  settings.setUrl(url);
  notice(`saved server URL ${url}`);
}
