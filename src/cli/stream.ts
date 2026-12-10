import type { StoredNotification } from '../shared/schemas.ts';
import type { PopApi } from './api.ts';

const PING = 'ping';
const PONG = 'pong';
const PING_INTERVAL_MS = 30_000;
const PONG_TIMEOUT_MS = 10_000;

export const POLICY_VIOLATION = 1008;

export type StreamEnd =
  { kind: 'closed'; code: number; reason: string } | { kind: 'stalled' } | { kind: 'failed' };

export class ConnectError extends Error {}

type Sink = (message: StoredNotification) => void;

// Messages that arrive before `attach` are held and replayed in order, so the
// caller can load history first without missing anything sent in the meantime.
export class MessageStream {
  readonly ended: Promise<StreamEnd>;
  private readonly socket: WebSocket;
  private buffered: StoredNotification[] = [];
  private sink: Sink | null = null;
  private finish!: (end: StreamEnd) => void;
  private finished = false;
  private readonly heartbeat: ReturnType<typeof setInterval>;
  private pongTimer: ReturnType<typeof setTimeout> | undefined;

  private constructor(socket: WebSocket) {
    this.socket = socket;
    this.ended = new Promise((resolve) => {
      this.finish = resolve;
    });
    socket.addEventListener('message', (event) => this.receive(String(event.data)));
    socket.addEventListener('close', (event) =>
      this.end({ kind: 'closed', code: event.code, reason: event.reason }),
    );
    socket.addEventListener('error', () => this.end({ kind: 'failed' }));
    this.heartbeat = setInterval(() => this.ping(), PING_INTERVAL_MS);
  }

  static connect(api: PopApi): Promise<MessageStream> {
    return new Promise((resolve, reject) => {
      const socket = api.openStream();
      socket.addEventListener('open', () => resolve(new MessageStream(socket)), { once: true });
      socket.addEventListener('error', () => reject(new ConnectError('cannot open stream')), {
        once: true,
      });
    });
  }

  attach(sink: Sink): void {
    for (const message of this.buffered) sink(message);
    this.buffered = [];
    this.sink = sink;
  }

  close(): void {
    this.end({ kind: 'closed', code: 1000, reason: 'client closed' });
  }

  private receive(data: string): void {
    clearTimeout(this.pongTimer);
    if (data === PONG) return;
    let message: StoredNotification;
    try {
      message = JSON.parse(data) as StoredNotification;
    } catch {
      return this.end({ kind: 'failed' });
    }
    if (this.sink) this.sink(message);
    else this.buffered.push(message);
  }

  private ping(): void {
    if (this.socket.readyState !== WebSocket.OPEN) return this.end({ kind: 'failed' });
    this.socket.send(PING);
    this.pongTimer = setTimeout(() => this.end({ kind: 'stalled' }), PONG_TIMEOUT_MS);
  }

  private end(result: StreamEnd): void {
    if (this.finished) return;
    this.finished = true;
    clearInterval(this.heartbeat);
    clearTimeout(this.pongTimer);
    this.socket.close();
    this.finish(result);
  }
}
