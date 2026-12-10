import type { StoredNotification } from '../shared/schemas.ts';
import { ApiError, type PageFetcher, type PopApi } from './api.ts';
import { FatalError } from './errors.ts';
import type { MessagePrinter } from './printer.ts';
import { MessageStream, POLICY_VIOLATION, type StreamEnd } from './stream.ts';
import { fetchAfter, fetchTail, type TailCount } from './tail.ts';

const BACKOFF_START_MS = 1000;
const BACKOFF_MAX_MS = 30_000;
const STABLE_CONNECTION_MS = 30_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const notice = (text: string) => process.stderr.write(`pop: ${text}\n`);

const isKeyRejected = (error: unknown) => error instanceof ApiError && error.status === 401;

function describeEnd(end: StreamEnd): string {
  if (end.kind === 'closed') return `closed by server (${end.code})`;
  return end.kind === 'stalled' ? 'no response from server' : 'connection error';
}

// Opens the stream before reading history so nothing sent in between is lost,
// then keeps reconnecting and catching up from the newest message seen. Only the
// first attempt fails fast, so a wrong URL or key is reported at once.
export class Follower {
  private readonly api: PopApi;
  private readonly printer: MessagePrinter;
  private readonly tail: TailCount;
  private readonly page: PageFetcher;
  private started = false;

  constructor(api: PopApi, printer: MessagePrinter, tail: TailCount) {
    this.api = api;
    this.printer = printer;
    this.tail = tail;
    this.page = (query) => api.page(query);
  }

  async run(): Promise<never> {
    let backoff = BACKOFF_START_MS;
    for (;;) {
      try {
        const uptime = await this.session();
        if (uptime >= STABLE_CONNECTION_MS) backoff = BACKOFF_START_MS;
      } catch (error) {
        if (!this.started || error instanceof FatalError || isKeyRejected(error)) throw error;
        notice(`${(error as Error).message}; retrying in ${backoff / 1000}s`);
      }
      await sleep(backoff);
      backoff = Math.min(backoff * 2, BACKOFF_MAX_MS);
    }
  }

  // Resolves with how long the stream stayed up, so a connection that keeps
  // failing right after opening does not reset the backoff.
  private async session(): Promise<number> {
    const stream = await this.open();
    try {
      for (const message of await this.backlog()) this.printer.print(message);
      this.started = true;
      stream.attach((message) => this.printer.print(message));
      const connectedAt = Date.now();
      const end = await stream.ended;
      if (end.kind === 'closed' && end.code === POLICY_VIOLATION) {
        throw new FatalError('access revoked: the API key or channel was removed');
      }
      notice(`connection lost (${describeEnd(end)}); reconnecting`);
      return Date.now() - connectedAt;
    } finally {
      stream.close();
    }
  }

  // A refused WebSocket upgrade carries no status, so a failed connect is
  // checked with a plain request to tell a rejected key from an unreachable server.
  private async open(): Promise<MessageStream> {
    try {
      return await MessageStream.connect(this.api);
    } catch (error) {
      await this.api.page({ limit: 1 });
      throw error;
    }
  }

  private backlog(): Promise<StoredNotification[]> {
    return this.started ? fetchAfter(this.page, this.printer.watermark) : this.initialBacklog();
  }

  // With --tail 0 nothing is printed, but the newest id is still recorded so a
  // later reconnect catches up from the right place.
  private async initialBacklog(): Promise<StoredNotification[]> {
    if (this.tail !== 0) return fetchTail(this.page, this.tail);
    const newest = (await fetchTail(this.page, 1)).at(-1);
    if (newest !== undefined) this.printer.skip(newest);
    return [];
  }
}
