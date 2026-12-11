import { parseArgs } from 'node:util';
import { UsageError } from './errors.ts';
import type { TailCount } from './tail.ts';

export interface SendArgs {
  title?: string;
  url?: string;
  channel?: string;
  message: string[];
  quiet: boolean;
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
      help: { type: 'boolean', short: 'h' },
    },
  });
  return {
    title: nonEmpty(values.title),
    url: nonEmpty(values.url),
    channel: values.channel,
    message: positionals,
    quiet: values.quiet ?? false,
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
