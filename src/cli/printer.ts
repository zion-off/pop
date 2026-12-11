import type { StoredNotification } from '../shared/schemas.ts';

const REMEMBERED_IDS = 1000;

const CONTROL_CHARACTERS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;

// Strips control characters, which could rewrite the terminal, and keeps tabs and newlines.
export const printable = (text: string) => text.replace(CONTROL_CHARACTERS, '');

// Lines after the first are indented: the rest of a multi-line message, then the link, if any.
export function formatMessage(message: StoredNotification): string {
  const [first = '', ...rest] = printable(message.message).split('\n');
  const head = `${new Date(message.createdAt).toISOString()} ${printable(message.title)}: ${first}`;
  // `== null`: a message from a server older than links has no url field at all.
  const more = message.url == null ? rest : [...rest, printable(message.url)];
  return [head, ...more.map((line) => `  ${line}`)].join('\n');
}

// Prints each message once. A message can arrive both from history and from the
// live stream, and concurrent sends can arrive out of id order, so duplicates are
// found by remembering recent ids rather than comparing against the newest one.
export class MessagePrinter {
  private readonly write: (text: string) => void;
  private readonly format: (message: StoredNotification) => string;
  private readonly seen = new Set<number>();
  private newest = 0;

  constructor(
    write: (text: string) => void,
    format: (message: StoredNotification) => string = formatMessage,
  ) {
    this.write = write;
    this.format = format;
  }

  get watermark(): number {
    return this.newest;
  }

  print(message: StoredNotification): void {
    if (!this.remember(message.id)) return;
    this.write(`${this.format(message)}\n`);
  }

  skip(message: StoredNotification): void {
    this.remember(message.id);
  }

  private remember(id: number): boolean {
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    this.newest = Math.max(this.newest, id);
    if (this.seen.size > REMEMBERED_IDS) {
      const oldest = this.seen.values().next().value;
      if (oldest !== undefined) this.seen.delete(oldest);
    }
    return true;
  }
}
