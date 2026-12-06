import { parseArgs } from 'node:util';

export interface SendArgs {
  title?: string;
  channel?: string;
  message: string[];
  quiet: boolean;
  help: boolean;
}

export function parseSendArgs(argv: string[]): SendArgs {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      title: { type: 'string', short: 't' },
      channel: { type: 'string', short: 'c' },
      quiet: { type: 'boolean', short: 'q' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  return {
    title: values.title,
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
