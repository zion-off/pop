import { setTimeout as delay } from 'node:timers/promises';
import type { StoredNotification } from '../shared/schemas.ts';
import { ApiError, type PopApi } from './api.ts';
import { FatalError } from './errors.ts';
import { MessageStream, POLICY_VIOLATION, type StreamEnd } from './stream.ts';

const BACKOFF_START_MS = 1000;
const BACKOFF_MAX_MS = 30_000;
const STABLE_CONNECTION_MS = 30_000;

const notice = (text: string) => process.stderr.write(`pop: ${text}\n`);

const isKeyRejected = (error: unknown) => error instanceof ApiError && error.status === 401;

function describeEnd(end: StreamEnd): string {
  if (end.kind === 'closed') return `closed by server (${end.code})`;
  return end.kind === 'stalled' ? 'no response from server' : 'connection error';
}

// What a subscription feeds a channel's messages to.
export interface StreamReader {
  // Runs once each connection is open, before its messages flow, and returns what was sent while
  // there was no connection. The first call has no connection before it to catch up on.
  catchUp(): Promise<StoredNotification[]>;
  receive(message: StoredNotification): void;
}

// Keeps a channel's stream open until stopped, reconnecting with backoff. Each connection opens
// before the reader catches up, so nothing sent in between is lost. Only the first attempt fails
// fast, so a wrong URL or key is reported at once.
export class Subscription {
  // Resolves once the first connection is open and caught up.
  readonly connected: Promise<void>;
  // Rejects if the first connection fails or access is revoked. Never resolves.
  readonly failed: Promise<never>;
  private readonly api: PopApi;
  private readonly reader: StreamReader;
  private readonly stopping = new AbortController();
  private stream: MessageStream | null = null;
  private started = false;
  private markConnected!: () => void;
  private markFailed!: (error: unknown) => void;

  constructor(api: PopApi, reader: StreamReader) {
    this.api = api;
    this.reader = reader;
    this.connected = new Promise((resolve) => {
      this.markConnected = resolve;
    });
    this.failed = new Promise((_, reject) => {
      this.markFailed = reject;
    });
  }

  start(): void {
    this.keepConnected().catch((error: unknown) => this.markFailed(error));
  }

  stop(): void {
    this.stopping.abort();
    this.stream?.close();
  }

  private get stopped(): boolean {
    return this.stopping.signal.aborted;
  }

  private async keepConnected(): Promise<void> {
    let backoff = BACKOFF_START_MS;
    while (!this.stopped) {
      try {
        const uptime = await this.session();
        if (uptime >= STABLE_CONNECTION_MS) backoff = BACKOFF_START_MS;
      } catch (error) {
        if (this.stopped) return;
        if (!this.started || error instanceof FatalError || isKeyRejected(error)) throw error;
        notice(`${(error as Error).message}; retrying in ${backoff / 1000}s`);
      }
      await this.pause(backoff);
      backoff = Math.min(backoff * 2, BACKOFF_MAX_MS);
    }
  }

  // Waits before reconnecting, cut short by stop() so the process can exit at once.
  private async pause(ms: number): Promise<void> {
    if (this.stopped) return;
    await delay(ms, undefined, { signal: this.stopping.signal }).catch(() => {});
  }

  // Resolves with how long the stream stayed up, so a connection that keeps
  // failing right after opening does not reset the backoff.
  private async session(): Promise<number> {
    const stream = await this.open();
    this.stream = stream;
    try {
      if (this.stopped) return 0;
      for (const message of await this.reader.catchUp()) this.reader.receive(message);
      this.started = true;
      stream.attach((message) => this.reader.receive(message));
      this.markConnected();
      const connectedAt = Date.now();
      const end = await stream.ended;
      if (this.stopped) return 0;
      if (end.kind === 'closed' && end.code === POLICY_VIOLATION) {
        throw new FatalError('access revoked: the API key or channel was removed');
      }
      notice(`connection lost (${describeEnd(end)}); reconnecting`);
      return Date.now() - connectedAt;
    } finally {
      stream.close();
      this.stream = null;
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
}
