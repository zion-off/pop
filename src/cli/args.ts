import { parseArgs } from 'node:util';
import { LIMITS } from '../shared/limits.ts';
import { formatDuration, parseDuration } from './duration.ts';
import { UsageError } from './errors.ts';
import type { TailCount } from './tail.ts';

export interface SendArgs {
  title?: string;
  url?: string;
  channel?: string;
  message: string[];
  quiet: boolean;
  noPush: boolean;
  help: boolean;
}

// An empty -t or -u counts as none.
const nonEmpty = (value: string | undefined) => (value === '' ? undefined : value);

export function parseSendArgs(argv: string[]): SendArgs {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      title: { type: 'string', short: 't' },
      url: { type: 'string', short: 'u' },
      channel: { type: 'string', short: 'c' },
      quiet: { type: 'boolean', short: 'q' },
      'no-push': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  return {
    title: nonEmpty(values.title),
    url: nonEmpty(values.url),
    channel: values.channel,
    message: positionals,
    quiet: values.quiet ?? false,
    noPush: values['no-push'] ?? false,
    help: values.help ?? false,
  };
}

// Words are joined with spaces, like echo. A lone "-" means read stdin.
export function joinMessage(words: string[]): string {
  return words.join(' ');
}

export interface LogsArgs {
  channel?: string;
  tail: TailCount;
  follow: boolean;
  json: boolean;
  help: boolean;
}

export const DEFAULT_TAIL = 10;

function parseTail(value: string | undefined): TailCount {
  if (value === undefined) return DEFAULT_TAIL;
  if (value === 'all') return 'all';
  if (!/^\d+$/.test(value)) throw new UsageError(`invalid --tail '${value}' (use a number or all)`);
  return Number(value);
}

export function parseLogsArgs(argv: string[]): LogsArgs {
  const { values } = parseArgs({
    args: argv,
    allowPositionals: false,
    options: {
      channel: { type: 'string', short: 'c' },
      tail: { type: 'string', short: 'n' },
      follow: { type: 'boolean', short: 'f' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  return {
    channel: values.channel,
    tail: parseTail(values.tail),
    follow: values.follow ?? false,
    json: values.json ?? false,
    help: values.help ?? false,
  };
}

export interface AskArgs {
  title?: string;
  url?: string;
  channel?: string;
  options: string[];
  multiple: boolean;
  input?: string;
  // In seconds, or null to wait for as long as it takes.
  timeout: number | null;
  json: boolean;
  help: boolean;
  message: string[];
}

export const DEFAULT_ASK_TIMEOUT = 600;

// 0 means no timeout, which is returned as null.
export function parseTimeout(value: string | undefined): number | null {
  if (value === undefined) return DEFAULT_ASK_TIMEOUT;
  const seconds = parseDuration(value);
  if (seconds === null) {
    throw new UsageError(`invalid --timeout '${value}' (use e.g. 30s, 10m or 2h, or 0 for none)`);
  }
  if (seconds > LIMITS.maxAskSeconds) {
    throw new UsageError(`--timeout can be at most ${formatDuration(LIMITS.maxAskSeconds)}`);
  }
  return seconds === 0 ? null : seconds;
}

export function parseAskArgs(argv: string[]): AskArgs {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      title: { type: 'string', short: 't' },
      url: { type: 'string', short: 'u' },
      channel: { type: 'string', short: 'c' },
      option: { type: 'string', short: 'o', multiple: true },
      multiple: { type: 'boolean', short: 'm' },
      input: { type: 'string', short: 'i' },
      timeout: { type: 'string' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.multiple === true && values.option === undefined) {
    throw new UsageError('-m needs options to pick from (give them with -o)');
  }
  return {
    title: nonEmpty(values.title),
    url: nonEmpty(values.url),
    channel: values.channel,
    options: values.option ?? [],
    multiple: values.multiple ?? false,
    input: values.input,
    timeout: parseTimeout(values.timeout),
    json: values.json ?? false,
    help: values.help ?? false,
    message: positionals,
  };
}
