import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LIMITS } from '../src/shared/limits.ts';
import {
  actionSchema,
  answerBodySchema,
  createChannelBodySchema,
  messageQuerySchema,
  retentionDaysSchema,
  sendBodySchema,
  updateChannelBodySchema,
} from '../src/shared/schemas.ts';
import { parseTransports } from '../src/shared/webauthn.ts';

describe('retention days', () => {
  it('accepts whole days within bounds', () => {
    assert.equal(retentionDaysSchema.safeParse(1).success, true);
    assert.equal(retentionDaysSchema.safeParse(LIMITS.maxRetentionDays).success, true);
  });

  it('rejects zero, fractions and values past the maximum', () => {
    assert.equal(retentionDaysSchema.safeParse(0).success, false);
    assert.equal(retentionDaysSchema.safeParse(1.5).success, false);
    assert.equal(retentionDaysSchema.safeParse(LIMITS.maxRetentionDays + 1).success, false);
  });
});

describe('message query', () => {
  it('defaults to one page and coerces cursors from the query string', () => {
    assert.deepEqual(messageQuerySchema.parse({}), { limit: LIMITS.pageSize });
    assert.deepEqual(messageQuerySchema.parse({ before: '7', limit: '5' }), {
      before: 7,
      limit: 5,
    });
    assert.equal(messageQuerySchema.parse({ after: '0' }).after, 0);
  });

  it('rejects both cursors together and out-of-range limits', () => {
    assert.equal(messageQuerySchema.safeParse({ before: '2', after: '1' }).success, false);
    assert.equal(messageQuerySchema.safeParse({ limit: '0' }).success, false);
    assert.equal(
      messageQuerySchema.safeParse({ limit: String(LIMITS.maxMessagePage + 1) }).success,
      false,
    );
  });
});

describe('request bodies', () => {
  it('lets a channel update change only the push setting', () => {
    assert.equal(updateChannelBodySchema.safeParse({ pushEnabled: false }).success, true);
    assert.equal(updateChannelBodySchema.safeParse({ pushEnabled: 'no' }).success, false);
    assert.equal(updateChannelBodySchema.safeParse({}).success, false);
  });

  it('requires a message and makes the title optional', () => {
    assert.equal(sendBodySchema.safeParse({ message: 'hi' }).success, true);
    assert.equal(sendBodySchema.safeParse({ message: 'hi', push: false }).success, true);
    assert.equal(sendBodySchema.safeParse({ message: 'hi', push: 'no' }).success, false);
    assert.equal(sendBodySchema.safeParse({ title: 'hi' }).success, false);
    assert.equal(sendBodySchema.safeParse({ message: '   ' }).success, false);
  });

  it('accepts an http(s) link up to the limit and nothing else', () => {
    const send = (url: string) => sendBodySchema.safeParse({ message: 'hi', url }).success;
    assert.equal(send('https://ci.example/runs/9'), true);
    assert.equal(send('http://localhost:8080/x'), true);
    assert.equal(send(`https://a.example/${'x'.repeat(LIMITS.url)}`), false);
    assert.equal(send('javascript:alert(1)'), false);
    assert.equal(send('ftp://a.example/f'), false);
    assert.equal(send('not a url'), false);
  });

  it('rejects an oversized message', () => {
    const message = 'x'.repeat(LIMITS.message + 1);
    assert.equal(sendBodySchema.safeParse({ message }).success, false);
  });

  it('defaults a new channel to the global retention', () => {
    assert.equal(createChannelBodySchema.parse({ name: ' alerts ' }).retentionDays, null);
    assert.equal(createChannelBodySchema.parse({ name: ' alerts ' }).name, 'alerts');
  });

  it('rejects a channel update that changes nothing', () => {
    assert.equal(updateChannelBodySchema.safeParse({}).success, false);
    assert.equal(updateChannelBodySchema.safeParse({ retentionDays: null }).success, true);
  });
});

describe('transports', () => {
  it('keeps known transports and drops the rest', () => {
    assert.deepEqual(parseTransports(['internal', 'carrier-pigeon', 'hybrid']), [
      'internal',
      'hybrid',
    ]);
  });
});

describe('asks', () => {
  const ask = (card: object) => sendBodySchema.safeParse({ message: 'Ship?', ask: card }).success;

  it('accepts options, a field, or both', () => {
    assert.equal(ask({ options: ['Yes', 'No'] }), true);
    assert.equal(ask({ input: { label: 'Reason' } }), true);
    assert.equal(ask({ options: ['Yes'], input: { label: 'Reason' }, closesIn: 600 }), true);
  });

  it('rejects an ask with nothing to answer', () => {
    assert.equal(ask({}), false);
    assert.equal(ask({ closesIn: 600 }), false);
  });

  it('rejects repeated, blank, long or too many options', () => {
    assert.equal(ask({ options: ['Yes', 'Yes'] }), false);
    assert.equal(ask({ options: [' '] }), false);
    assert.equal(ask({ options: ['x'.repeat(LIMITS.askOption + 1)] }), false);
    assert.equal(ask({ options: ['a', 'b', 'c', 'd', 'e'] }), false);
    assert.equal(ask({ options: [] }), false);
  });

  it('rejects a timeout of zero, a fraction, or past the maximum', () => {
    assert.equal(ask({ options: ['Yes'], closesIn: 0 }), false);
    assert.equal(ask({ options: ['Yes'], closesIn: 1.5 }), false);
    assert.equal(ask({ options: ['Yes'], closesIn: LIMITS.maxAskSeconds + 1 }), false);
  });

  it('rejects an answer whose message would pass the message limit', () => {
    const picks = LIMITS.askOptions * LIMITS.askOption + (LIMITS.askOptions - 1) * 2;
    const longest = LIMITS.message - picks - 2;
    assert.equal(answerBodySchema.safeParse({ text: 'x'.repeat(longest) }).success, true);
    assert.equal(answerBodySchema.safeParse({ text: 'x'.repeat(longest + 1) }).success, false);
  });

  it('allows several options only on an ask that has options', () => {
    assert.equal(ask({ options: ['a', 'b'], multiple: true }), true);
    assert.equal(ask({ input: { label: 'Reason' }, multiple: true }), false);
  });

  it('rejects an answer that repeats an option', () => {
    assert.equal(answerBodySchema.safeParse({ options: ['a', 'a'] }).success, false);
  });

  it('rejects an answer with neither an option nor text', () => {
    assert.equal(answerBodySchema.safeParse({}).success, false);
    assert.equal(answerBodySchema.safeParse({ text: '  ' }).success, false);
    assert.deepEqual(answerBodySchema.parse({ options: ['Yes'], text: ' later ' }), {
      options: ['Yes'],
      text: 'later',
    });
  });

  it('tells asks and answers apart by type', () => {
    assert.equal(actionSchema.parse({ type: 'ask', options: ['Yes'] }).type, 'ask');
    assert.equal(actionSchema.parse({ type: 'answer', text: 'ok' }).type, 'answer');
    assert.equal(actionSchema.safeParse({ type: 'answer' }).success, false);
    assert.equal(actionSchema.safeParse({ type: 'poll', options: ['Yes'] }).success, false);
  });
});
