import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LIMITS } from '../src/shared/limits.ts';
import {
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
