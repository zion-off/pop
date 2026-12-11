import type { StoredNotification } from '../shared/schemas.ts';
import type { PageFetcher } from './api.ts';
import type { MessagePrinter } from './printer.ts';
import type { StreamReader } from './subscription.ts';
import { fetchAfter, fetchTail, type TailCount } from './tail.ts';

// Prints a channel's messages as they arrive: first the last `tail` of them, then after each
// reconnect, everything newer than the newest one printed.
export class Follower implements StreamReader {
  private readonly page: PageFetcher;
  private readonly printer: MessagePrinter;
  private readonly tail: TailCount;
  private caughtUp = false;

  constructor(page: PageFetcher, printer: MessagePrinter, tail: TailCount) {
    this.page = page;
    this.printer = printer;
    this.tail = tail;
  }

  async catchUp(): Promise<StoredNotification[]> {
    const missed = this.caughtUp
      ? await fetchAfter(this.page, this.printer.watermark)
      : await this.initialBacklog();
    this.caughtUp = true;
    return missed;
  }

  receive(message: StoredNotification): void {
    this.printer.print(message);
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
