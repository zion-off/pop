import { PopApi, type PageQuery } from './api.ts';
import { parseLogsArgs } from './args.ts';
import { channelName, resolveKey, serverUrl } from './config.ts';
import { Follower } from './follow.ts';
import { formatMessage, MessagePrinter } from './printer.ts';
import { Subscription } from './subscription.ts';
import { fetchTail } from './tail.ts';

export const LOGS_USAGE = `Usage: pop logs [-c CHANNEL] [-n|--tail N|all] [-f] [--json]

Print a channel's recent messages, oldest first.

Options:
  -c, --channel CHANNEL   Channel to read (default $POP_CHANNEL, else "default")
  -n, --tail N|all        Number of most recent messages to show (default 10)
  -f, --follow            Keep running and print new messages as they arrive
      --json              Print one JSON object per line, with the fields the API returns
`;

function exitOnClosedPipe(error: NodeJS.ErrnoException): void {
  if (error.code === 'EPIPE') process.exit(0);
  throw error;
}

export async function logs(argv: string[]): Promise<void> {
  const args = parseLogsArgs(argv);
  if (args.help) {
    process.stdout.write(LOGS_USAGE);
    return;
  }
  process.stdout.on('error', exitOnClosedPipe);
  const api = new PopApi(serverUrl(), resolveKey(channelName(args.channel)));
  const printer = new MessagePrinter(
    (text) => process.stdout.write(text),
    args.json ? (message) => JSON.stringify(message) : formatMessage,
  );

  const page = (query: PageQuery) => api.page(query);
  if (args.follow) {
    const subscription = new Subscription(api, new Follower(page, printer, args.tail));
    subscription.start();
    return subscription.failed;
  }
  for (const message of await fetchTail(page, args.tail)) {
    printer.print(message);
  }
}
