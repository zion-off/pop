import { setTimeout as delay } from 'node:timers/promises';
import { LIMITS, MS_PER_SECOND } from '../shared/limits.ts';
import type { AnswerAction, AskBody, SendBody, StoredNotification } from '../shared/schemas.ts';
import { PopApi, type PageFetcher } from './api.ts';
import { DEFAULT_ASK_TIMEOUT, parseAskArgs, type AskArgs } from './args.ts';
import { channelName, resolveKey, serverUrl } from './config.ts';
import { formatDuration } from './duration.ts';
import { TIMED_OUT_EXIT, TimedOutError } from './errors.ts';
import { readMessage } from './input.ts';
import { printable } from './printer.ts';
import { Subscription, type StreamReader } from './subscription.ts';
import { fetchAfter, fetchBackTo, fetchTail } from './tail.ts';

const DEFAULT_INPUT_LABEL = 'Reply';

export const ASK_USAGE = `Usage: pop ask [-c CHANNEL] [-t TITLE] [-u URL] [-o OPTION]... [-m] [-i LABEL]
               [--timeout DURATION] [--json] [MESSAGE...]

Send a question and wait for its answer in the app, then print the answer.

Options:
  -c, --channel CHANNEL   Channel to ask in (default $POP_CHANNEL, else "default")
  -t, --title TITLE       Title (default the channel name)
  -u, --url URL           Link shown with the question
  -o, --option OPTION     An answer to pick; repeat for up to ${LIMITS.askOptions}
  -m, --multiple          Allow picking one or more of the options, instead of one
  -i, --input LABEL       A field to type the answer in, with this label. With -o, it is optional
      --timeout DURATION  How long to wait, like 30s, 10m or 2h (default ${formatDuration(DEFAULT_ASK_TIMEOUT)}, at most ${formatDuration(LIMITS.maxAskSeconds)});
                          0 waits until answered. The question closes when the wait ends
      --json              Print {"id", "options", "text"}, where id is the answer's

With neither -o nor -i, the answer is typed in a field labelled "${DEFAULT_INPUT_LABEL}".
With no MESSAGE, or with "-", the question is read from standard input.

Prints each picked option on its own line, then the typed text. With both -o and -i, use --json
to tell them apart. Exits with ${TIMED_OUT_EXIT} if nothing was answered in time.

Examples:
  pop ask -c agent -o Approve -o Reject -i Reason "Deploy v2 to production?"
  pop ask -m -o eu-west-1 -o us-east-1 -o ap-south-1 "Which regions get the cache change?"
  pop ask --timeout 1h "Which branch should I rebase onto?"
`;

export type Answer = StoredNotification & { action: AnswerAction };

const isAnswer = (message: StoredNotification): message is Answer =>
  message.action?.type === 'answer';

// With neither options nor a label, the answer is typed in a field with the default label.
function card(args: AskArgs): Pick<AskBody, 'options' | 'multiple' | 'input'> {
  if (args.options.length === 0 && args.input === undefined) {
    return { input: { label: DEFAULT_INPUT_LABEL } };
  }
  return {
    options: args.options.length > 0 ? args.options : undefined,
    multiple: args.multiple || undefined,
    input: args.input === undefined ? undefined : { label: args.input },
  };
}

export function askBody(args: AskArgs, message: string): SendBody {
  return {
    message,
    title: args.title,
    url: args.url,
    ask: { ...card(args), closesIn: args.timeout ?? undefined },
  };
}

// Each picked option on its own line, then the text. With both, use answerJson to tell them apart.
export function formatAnswer(answer: Answer): string {
  const { options = [], text } = answer.action;
  return [...options, ...(text === undefined ? [] : [text])].map(printable).join('\n');
}

// Every field, with null for what is absent, so programs need not check which exist. The id is
// the answer's own.
export function answerJson(answer: Answer): string {
  const { options, text } = answer.action;
  return JSON.stringify({ id: answer.id, options: options ?? null, text: text ?? null });
}

// Watches a channel for the answer to one ask. The stream opens before the ask is sent, so an
// answer could in principle arrive before the ask's id is known; answers are held until it is.
export class AnswerWaiter implements StreamReader {
  readonly answer: Promise<Answer>;
  private readonly page: PageFetcher;
  private resolve!: (answer: Answer) => void;
  private found: Answer | null = null;
  private askId: number | null = null;
  private readonly early = new Map<number, Answer>();
  private newest: number | null = null;

  constructor(page: PageFetcher) {
    this.page = page;
    this.answer = new Promise((resolve) => {
      this.resolve = resolve;
    });
  }

  // The first call only marks where to start. Once the ask is sent, its answer can only come after
  // it, so catching up reads back from the newest message to the answer or the ask. Reading on
  // from the newest one seen could skip an answer that arrived out of id order, and reading on
  // from the ask could take long in a busy channel.
  async catchUp(): Promise<StoredNotification[]> {
    const askId = this.askId;
    if (askId !== null) {
      return fetchBackTo(this.page, askId, (message) => this.answers(askId, message));
    }
    if (this.newest !== null) return fetchAfter(this.page, this.newest);
    this.newest = (await fetchTail(this.page, 1)).at(-1)?.id ?? 0;
    return [];
  }

  receive(message: StoredNotification): void {
    this.newest = Math.max(this.newest ?? 0, message.id);
    if (!isAnswer(message) || message.replyTo === null) return;
    if (this.askId === null) this.early.set(message.replyTo, message);
    else if (this.answers(this.askId, message)) this.settle(message);
  }

  expect(askId: number): void {
    this.askId = askId;
    const early = this.early.get(askId);
    this.early.clear();
    if (early !== undefined) this.settle(early);
  }

  // Reads what the stream may have missed, for a connection that died without saying so.
  async lastLook(): Promise<Answer | null> {
    for (const message of await this.catchUp()) this.receive(message);
    return this.found;
  }

  private answers(askId: number, message: StoredNotification): message is Answer {
    return isAnswer(message) && message.replyTo === askId;
  }

  private settle(answer: Answer): void {
    this.found ??= answer;
    this.resolve(answer);
  }
}

export type WaitTiming = {
  // After the deadline, how long to keep listening: an answer accepted just before the ask closed
  // may still be on its way down the stream.
  graceMs: number;
  // How long the last look at the history may take.
  lastLookMs: number;
};

const WAIT_TIMING: WaitTiming = { graceMs: 2000, lastLookMs: 5000 };

type AnswerSource = Pick<AnswerWaiter, 'answer' | 'lastLook'>;

// After the deadline: a moment more on the stream, then one look at the history, since a
// connection can die without saying so. The stream is heard throughout. A look that fails or
// hangs, as it would with the network down, counts as no answer.
async function lastChance(
  waiter: AnswerSource,
  timing: WaitTiming,
  signal: AbortSignal,
): Promise<Answer | null> {
  const streamed = await Promise.race([waiter.answer, delay(timing.graceMs, null, { signal })]);
  if (streamed !== null) return streamed;
  return Promise.race([
    waiter.answer,
    waiter.lastLook().catch(() => null),
    delay(timing.lastLookMs, null, { signal }),
  ]);
}

// Waits for the answer, up to `seconds` if given, or until the subscription fails.
export async function answerWithin(
  waiter: AnswerSource,
  failed: Promise<never>,
  seconds: number | null,
  signal: AbortSignal,
  timing: WaitTiming = WAIT_TIMING,
): Promise<Answer> {
  if (seconds === null) return Promise.race([waiter.answer, failed]);
  const timedOut = delay(seconds * MS_PER_SECOND, null, { signal });
  const answer =
    (await Promise.race([waiter.answer, failed, timedOut])) ??
    (await lastChance(waiter, timing, signal));
  if (answer === null) throw new TimedOutError(`no answer within ${formatDuration(seconds)}`);
  return answer;
}

export async function ask(argv: string[]): Promise<void> {
  const args = parseAskArgs(argv);
  if (args.help) {
    process.stdout.write(ASK_USAGE);
    return;
  }
  const api = new PopApi(serverUrl(), resolveKey(channelName(args.channel)));
  const body = askBody(args, await readMessage(args.message));
  const format = args.json ? answerJson : formatAnswer;

  const waiter = new AnswerWaiter((query) => api.page(query));
  const subscription = new Subscription(api, waiter);
  const timer = new AbortController();
  subscription.start();
  try {
    await Promise.race([subscription.connected, subscription.failed]);
    waiter.expect(await api.send(body));
    const answer = await answerWithin(waiter, subscription.failed, args.timeout, timer.signal);
    process.stdout.write(`${format(answer)}\n`);
  } finally {
    timer.abort();
    subscription.stop();
  }
}
