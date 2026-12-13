import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LIMITS } from '../src/shared/limits.ts';
import type { StoredNotification } from '../src/shared/schemas.ts';
import type { PageFetcher, PageQuery } from '../src/cli/api.ts';
import { DEFAULT_TAIL, parseLogsArgs } from '../src/cli/args.ts';
import { UsageError } from '../src/cli/errors.ts';
import { formatMessage, MessagePrinter } from '../src/cli/printer.ts';
import { MessageStream } from '../src/cli/stream.ts';
import { fetchAfter, fetchTail } from '../src/cli/tail.ts';

function message(id: number, text = `m${id}`): StoredNotification {
  return {
    id,
    channelId: 'c',
    channelName: 'deploys',
    title: 'deploys',
    message: text,
    url: null,
    replyTo: null,
    action: null,
    createdAt: Date.UTC(2026, 11, 10, 5, 4, 55),
  };
}

function fakeServer(total: number) {
  const all = Array.from({ length: total }, (_, i) => message(i + 1));
  const queries: PageQuery[] = [];
  const page: PageFetcher = async (query) => {
    queries.push(query);
    const forward = query.after !== undefined;
    const rows = forward
      ? all.filter((m) => m.id > (query.after ?? 0))
      : all.filter((m) => query.before === undefined || m.id < query.before).reverse();
    const items = rows.slice(0, query.limit);
    const last = items.at(-1);
    return { items, next: rows.length > query.limit && last ? last.id : null };
  };
  return { page, queries };
}

describe('parseLogsArgs', () => {
  it('defaults to the last 10 messages without following', () => {
    const args = parseLogsArgs([]);
    assert.equal(args.tail, DEFAULT_TAIL);
    assert.equal(args.follow, false);
  });

  it('reads channel, tail and follow in short and long form', () => {
    assert.deepEqual(parseLogsArgs(['-c', 'ci', '-n', '25', '-f']), {
      channel: 'ci',
      tail: 25,
      follow: true,
      json: false,
      help: false,
    });
    assert.equal(parseLogsArgs(['--tail', 'all']).tail, 'all');
    assert.equal(parseLogsArgs(['--tail', '0']).tail, 0);
  });

  it('reads --json', () => {
    assert.equal(parseLogsArgs(['--json']).json, true);
  });

  it('rejects a tail that is not a number or all', () => {
    assert.throws(() => parseLogsArgs(['--tail=-3']), UsageError);
    assert.throws(() => parseLogsArgs(['-n', 'lots']), UsageError);
    assert.throws(() => parseLogsArgs(['extra']));
  });
});

describe('fetchTail', () => {
  it('returns the newest messages oldest first', async () => {
    const { page } = fakeServer(50);
    const ids = (await fetchTail(page, 3)).map((m) => m.id);
    assert.deepEqual(ids, [48, 49, 50]);
  });

  it('pages backwards until it has enough', async () => {
    const { page, queries } = fakeServer(250);
    const messages = await fetchTail(page, 150);
    assert.equal(messages.length, 150);
    assert.equal(messages[0]?.id, 101);
    assert.equal(messages.at(-1)?.id, 250);
    assert.deepEqual(
      queries.map((q) => q.limit),
      [LIMITS.maxMessagePage, 50],
    );
  });

  it('returns everything for all and stops at the end', async () => {
    const { page } = fakeServer(230);
    const messages = await fetchTail(page, 'all');
    assert.equal(messages.length, 230);
    assert.equal(messages[0]?.id, 1);
  });

  it('asks for nothing when the count is zero', async () => {
    const { page, queries } = fakeServer(5);
    assert.deepEqual(await fetchTail(page, 0), []);
    assert.equal(queries.length, 0);
  });

  it('copes with fewer messages than requested', async () => {
    const { page } = fakeServer(4);
    assert.equal((await fetchTail(page, 10)).length, 4);
  });
});

describe('fetchAfter', () => {
  it('pages forward through every newer message', async () => {
    const { page } = fakeServer(230);
    const ids = (await fetchAfter(page, 20)).map((m) => m.id);
    assert.equal(ids.length, 210);
    assert.equal(ids[0], 21);
    assert.equal(ids.at(-1), 230);
  });

  it('returns nothing when already current', async () => {
    const { page } = fakeServer(5);
    assert.deepEqual(await fetchAfter(page, 5), []);
  });
});

describe('MessagePrinter', () => {
  it('prints each message once, tolerating out-of-order ids', () => {
    const out: string[] = [];
    const printer = new MessagePrinter((text) => out.push(text));
    printer.print(message(1));
    printer.print(message(3));
    printer.print(message(2));
    printer.print(message(3));
    assert.equal(out.length, 3);
    assert.equal(printer.watermark, 3);
  });

  it('prints each message through the formatter it was given', () => {
    const out: string[] = [];
    const printer = new MessagePrinter(
      (text) => out.push(text),
      (m) => JSON.stringify(m),
    );
    const multiline = message(5, 'line one\nline two');
    printer.print(multiline);
    assert.equal(out.length, 1);
    assert.equal(out[0]?.endsWith('\n'), true);
    assert.deepEqual(JSON.parse(out[0] ?? ''), multiline);
  });

  it('records skipped messages without printing them', () => {
    const out: string[] = [];
    const printer = new MessagePrinter((text) => out.push(text));
    printer.skip(message(9));
    printer.print(message(9));
    assert.deepEqual(out, []);
    assert.equal(printer.watermark, 9);
  });
});

describe('formatMessage', () => {
  it('puts the time, title and text on one line', () => {
    assert.equal(formatMessage(message(1, 'done')), '2026-12-10T05:04:55.000Z deploys: done');
  });

  it('indents the lines after the first', () => {
    assert.equal(formatMessage(message(1, 'a\nb')), '2026-12-10T05:04:55.000Z deploys: a\n  b');
  });

  it('prints a message from a server older than links, which has no url field', () => {
    const { url: _url, ...older } = message(1, 'done');
    assert.equal(
      formatMessage(older as StoredNotification),
      '2026-12-10T05:04:55.000Z deploys: done',
    );
  });

  it('puts the link on its own indented line after the text', () => {
    const linked = { ...message(1, 'a\nb'), url: 'https://ci.example/9' };
    assert.equal(
      formatMessage(linked),
      '2026-12-10T05:04:55.000Z deploys: a\n  b\n  https://ci.example/9',
    );
  });
});

describe('formatMessage control characters', () => {
  it('drops escape sequences, carriage returns and other control characters', () => {
    const hostile = message(1, 'ok\u001b[2J\u001b]0;pwned\u0007\rgone\u009b');
    const line = formatMessage({ ...hostile, title: 'ti\u001btle' });
    assert.equal(line, '2026-12-10T05:04:55.000Z title: ok[2J]0;pwnedgone');
  });

  it('keeps tabs and newlines', () => {
    assert.equal(
      formatMessage(message(1, 'a\tb\nc')),
      '2026-12-10T05:04:55.000Z deploys: a\tb\n  c',
    );
  });
});

class FakeSocket extends EventTarget {
  readyState = 1;
  closed = 0;
  send(): void {}
  close(): void {
    this.closed += 1;
  }
  emit(data: string): void {
    this.dispatchEvent(new MessageEvent('message', { data }));
  }
}

async function connected() {
  const socket = new FakeSocket();
  const pending = MessageStream.connect({ openStream: () => socket } as never);
  socket.dispatchEvent(new Event('open'));
  return { socket, stream: await pending };
}

describe('MessageStream', () => {
  it('holds messages until a sink is attached, then replays them in order', async () => {
    const { socket, stream } = await connected();
    socket.emit(JSON.stringify(message(1)));
    socket.emit('pong');
    socket.emit(JSON.stringify(message(2)));
    const ids: number[] = [];
    stream.attach((m) => ids.push(m.id));
    socket.emit(JSON.stringify(message(3)));
    assert.deepEqual(ids, [1, 2, 3]);
    stream.close();
  });

  it('ends as failed instead of throwing on a frame that is not JSON', async () => {
    const { socket, stream } = await connected();
    stream.attach(() => {});
    socket.emit('<html>bad gateway</html>');
    assert.deepEqual(await stream.ended, { kind: 'failed' });
    assert.equal(socket.closed, 1);
  });

  it('reports the close code from the server', async () => {
    const { socket, stream } = await connected();
    socket.dispatchEvent(
      Object.assign(new Event('close'), { code: 1008, reason: 'access revoked' }),
    );
    assert.deepEqual(await stream.ended, { kind: 'closed', code: 1008, reason: 'access revoked' });
  });
});
