import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { MessagePage, StoredNotification } from '../src/shared/schemas.ts';
import type { PageQuery } from '../src/cli/api.ts';
import { parseAskArgs, parseTimeout } from '../src/cli/args.ts';
import {
  type Answer,
  AnswerWaiter,
  answerJson,
  answerWithin,
  askBody,
  formatAnswer,
} from '../src/cli/ask.ts';
import { TimedOutError } from '../src/cli/errors.ts';
import { formatDuration, parseDuration } from '../src/cli/duration.ts';

const base: StoredNotification = {
  id: 1,
  channelId: 'c1',
  channelName: 'agent',
  title: 'Deploy',
  message: 'Ship it?',
  url: null,
  replyTo: null,
  action: null,
  createdAt: 1,
};

const answer = (id: number, replyTo: number, option = 'Yes') => ({
  ...base,
  id,
  replyTo,
  action: { type: 'answer' as const, options: [option] },
});

describe('parseTimeout', () => {
  it('defaults to 10 minutes', () => {
    assert.equal(parseTimeout(undefined), 600);
  });

  it('reads seconds, minutes and hours, and a bare number as seconds', () => {
    assert.equal(parseTimeout('30s'), 30);
    assert.equal(parseTimeout('10m'), 600);
    assert.equal(parseTimeout('2h'), 7200);
    assert.equal(parseTimeout('45'), 45);
  });

  it('treats 0 as no timeout', () => {
    assert.equal(parseTimeout('0'), null);
    assert.equal(parseTimeout('0m'), null);
  });

  it('rejects other forms and anything over a week', () => {
    assert.throws(() => parseTimeout('10 minutes'), /invalid --timeout/);
    assert.throws(() => parseTimeout('-5s'), /invalid --timeout/);
    assert.throws(() => parseTimeout('1.5h'), /invalid --timeout/);
    assert.throws(() => parseTimeout('169h'), /at most 168h/);
  });
});

describe('durations', () => {
  it('reads nothing that is not a whole count with an optional unit', () => {
    assert.equal(parseDuration('90'), 90);
    assert.equal(parseDuration('2days'), null);
  });

  it('formats with the largest whole unit', () => {
    assert.equal(formatDuration(7200), '2h');
    assert.equal(formatDuration(600), '10m');
    assert.equal(formatDuration(90), '90s');
  });
});

describe('askBody', () => {
  it('sends options, a field and the timeout', () => {
    const args = parseAskArgs(['-o', 'Approve', '-o', 'Reject', '-i', 'Reason', 'Ship?']);
    assert.deepEqual(askBody(args, 'Ship?').ask, {
      options: ['Approve', 'Reject'],
      multiple: undefined,
      input: { label: 'Reason' },
      closesIn: 600,
    });
  });

  it('rejects -m without options to pick from', () => {
    assert.throws(() => parseAskArgs(['-m', 'Regions?']), /-m needs options/);
    assert.throws(() => parseAskArgs(['-m', '-i', 'Why', 'Regions?']), /-m needs options/);
  });

  it('allows picking several options with -m', () => {
    const args = parseAskArgs(['-m', '-o', 'eu', '-o', 'us', 'Regions?']);
    assert.equal(askBody(args, 'Regions?').ask?.multiple, true);
  });

  it('asks for a typed reply when given neither options nor a field', () => {
    const args = parseAskArgs(['--timeout', '0', 'Which branch?']);
    assert.deepEqual(askBody(args, 'Which branch?').ask, {
      input: { label: 'Reply' },
      closesIn: undefined,
    });
  });

  it('passes the title and link, and treats empty ones as none', () => {
    const body = askBody(parseAskArgs(['-t', 'Deploy', '-u', 'https://a.example', 'x']), 'x');
    assert.equal(body.title, 'Deploy');
    assert.equal(body.url, 'https://a.example');
    const empty = askBody(parseAskArgs(['-t', '', '-u', '', 'x']), 'x');
    assert.equal(empty.title, undefined);
    assert.equal(empty.url, undefined);
  });
});

describe('formatAnswer and answerJson', () => {
  const answered = (options?: string[], text?: string) => ({
    ...base,
    id: 9,
    action: { type: 'answer' as const, options, text },
  });

  it('prints each option on its own line, then the text', () => {
    assert.equal(formatAnswer(answered(['Yes'])), 'Yes');
    assert.equal(formatAnswer(answered(undefined, 'main')), 'main');
    assert.equal(formatAnswer(answered(['Yes'], 'after 5pm')), 'Yes\nafter 5pm');
    assert.equal(formatAnswer(answered(['eu-west-1', 'us-east-1'])), 'eu-west-1\nus-east-1');
  });

  it('strips control characters but keeps newlines', () => {
    assert.equal(formatAnswer(answered(undefined, 'a\u001b[2Jb\nc')), 'a[2Jb\nc');
  });

  it('prints JSON with every field, null when absent', () => {
    assert.equal(answerJson(answered(['Yes'])), '{"id":9,"options":["Yes"],"text":null}');
  });
});

function pages(messages: StoredNotification[]) {
  const queries: PageQuery[] = [];
  const fetch = async (query: PageQuery): Promise<MessagePage> => {
    queries.push(query);
    const newestFirst = [...messages].sort((a, b) => b.id - a.id);
    if (query.after !== undefined) {
      const after = query.after;
      return { items: newestFirst.filter((m) => m.id > after).reverse(), next: null };
    }
    return { items: newestFirst.slice(0, query.limit), next: null };
  };
  return { fetch, queries };
}

describe('AnswerWaiter', () => {
  const settled = (promise: Promise<unknown>) =>
    Promise.race([promise.then(() => true), new Promise((r) => setTimeout(() => r(false), 10))]);

  it('resolves with the answer to its ask and ignores everything else', async () => {
    const waiter = new AnswerWaiter(pages([]).fetch);
    await waiter.catchUp();
    waiter.expect(5);
    waiter.receive({ ...base, id: 6, replyTo: 5 });
    waiter.receive(answer(7, 4));
    assert.equal(await settled(waiter.answer), false);
    waiter.receive(answer(8, 5));
    assert.equal((await waiter.answer).id, 8);
  });

  it('keeps an answer that arrives before the ask’s id is known', async () => {
    const waiter = new AnswerWaiter(pages([]).fetch);
    await waiter.catchUp();
    waiter.receive(answer(8, 5));
    waiter.expect(5);
    assert.equal((await waiter.answer).id, 8);
  });

  it('starts from the newest message, then reads back to the answer on reconnect', async () => {
    const history = [base, { ...base, id: 3 }];
    const waiter = new AnswerWaiter(pages(history).fetch);
    assert.deepEqual(await waiter.catchUp(), []);
    waiter.expect(4);
    history.push({ ...base, id: 4 }, answer(5, 4), { ...base, id: 6 });
    const missed = await waiter.catchUp();
    assert.deepEqual(
      missed.map((message) => message.id),
      [6, 5],
    );
    for (const message of missed) waiter.receive(message);
    assert.equal((await waiter.answer).id, 5);
  });

  it('finds an answer delivered out of order, below a newer message seen first', async () => {
    const history: StoredNotification[] = [base];
    const waiter = new AnswerWaiter(pages(history).fetch);
    await waiter.catchUp();
    waiter.expect(2);
    // A later message arrives first; the answer, with a lower id, never reaches the stream.
    waiter.receive({ ...base, id: 4 });
    history.push({ ...base, id: 2 }, answer(3, 2), { ...base, id: 4 });
    for (const message of await waiter.catchUp()) waiter.receive(message);
    assert.equal((await waiter.answer).id, 3);
  });

  it('reads back no further than the ask', async () => {
    const history: StoredNotification[] = [base];
    const waiter = new AnswerWaiter(pages(history).fetch);
    await waiter.catchUp();
    waiter.expect(2);
    history.push({ ...base, id: 2 }, { ...base, id: 3 });
    assert.deepEqual(
      (await waiter.catchUp()).map((message) => message.id),
      [3],
    );
  });

  it('finds an answer the stream missed on a last look', async () => {
    const history: StoredNotification[] = [base];
    const waiter = new AnswerWaiter(pages(history).fetch);
    await waiter.catchUp();
    waiter.expect(2);
    assert.equal(await waiter.lastLook(), null);
    history.push({ ...base, id: 2 }, answer(3, 2));
    assert.equal((await waiter.lastLook())?.id, 3);
  });
});

describe('answerWithin', () => {
  const TIMING = { graceMs: 20, lastLookMs: 40 };
  const SECONDS = 0.01;
  const never = <T>() => new Promise<T>(() => {});
  const after = <T>(ms: number, value: T) =>
    new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));
  const waitFor = (source: { answer: Promise<Answer>; lastLook: () => Promise<Answer | null> }) =>
    answerWithin(source, never(), SECONDS, new AbortController().signal, TIMING);
  const found = answer(9, 1);

  it('returns the answer the stream delivers in time', async () => {
    const result = await waitFor({ answer: Promise.resolve(found), lastLook: async () => null });
    assert.equal(result.id, 9);
  });

  it('takes an answer found by the last look', async () => {
    const result = await waitFor({ answer: never(), lastLook: async () => found });
    assert.equal(result.id, 9);
  });

  it('takes an answer the stream delivers while the last look hangs', async () => {
    const result = await waitFor({ answer: after(35, found), lastLook: never });
    assert.equal(result.id, 9);
  });

  it('times out when the last look finds nothing, fails or hangs', async () => {
    for (const lastLook of [
      async () => null,
      async () => Promise.reject(new Error('down')),
      never,
    ]) {
      await assert.rejects(waitFor({ answer: never(), lastLook }), TimedOutError);
    }
  });

  it('waits with no deadline when there is no timeout', async () => {
    const source = { answer: after(30, found), lastLook: async () => null };
    const result = await answerWithin(source, never(), null, new AbortController().signal, TIMING);
    assert.equal(result.id, 9);
  });

  it('ends with the subscription’s failure', async () => {
    const failed = Promise.reject(new Error('access revoked'));
    const source = { answer: never<Answer>(), lastLook: async () => null };
    await assert.rejects(
      answerWithin(source, failed, null, new AbortController().signal),
      /access revoked/,
    );
  });
});
