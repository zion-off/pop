import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import { describe, it } from 'node:test';
import type { VapidKeys } from '@block65/webcrypto-web-push';
import { LIMITS } from '../src/shared/limits.ts';
import type { StoredSubscription } from '../src/worker/repositories/subscriptions.ts';
import {
  MAX_PUSH_PAYLOAD_BYTES,
  toPushPayload,
  WebPushSender,
  type SubscriptionStore,
} from '../src/worker/services/push.ts';

const PAYLOAD = { title: 'Build', message: 'Done', channel: 'ci' };

function createEcdhKeys() {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    publicKey: ecdh.getPublicKey().toString('base64url'),
    privateKey: ecdh.getPrivateKey().toString('base64url'),
  };
}

function createVapid(): VapidKeys {
  return { subject: 'https://example.com', ...createEcdhKeys() };
}

function createSubscription(endpoint: string): StoredSubscription {
  return {
    endpoint,
    p256dh: createEcdhKeys().publicKey,
    auth: randomBytes(16).toString('base64url'),
  };
}

class FakeStore implements SubscriptionStore {
  readonly deleted: string[] = [];
  private readonly subscriptions: StoredSubscription[];

  constructor(subscriptions: StoredSubscription[]) {
    this.subscriptions = subscriptions;
  }

  async list(): Promise<StoredSubscription[]> {
    return this.subscriptions;
  }

  async delete(endpoint: string): Promise<void> {
    this.deleted.push(endpoint);
  }
}

describe('toPushPayload', () => {
  it('leaves short text alone', () => {
    assert.deepEqual(toPushPayload(PAYLOAD), PAYLOAD);
  });

  it('keeps the notification id so a tap can open it', () => {
    assert.equal(toPushPayload({ ...PAYLOAD, notificationId: 9 }).notificationId, 9);
  });

  it('cuts long text and marks the cut', () => {
    const payload = toPushPayload({
      ...PAYLOAD,
      title: 't'.repeat(LIMITS.pushTitle + 50),
      message: 'm'.repeat(LIMITS.pushMessage + 50),
    });
    assert.equal(Array.from(payload.title).length, LIMITS.pushTitle);
    assert.equal(Array.from(payload.message).length, LIMITS.pushMessage);
    assert.ok(payload.message.endsWith('…'));
  });

  it('cuts the message further so a push of multi-byte text and a long link still fits', () => {
    const url = `https://a.example/${'ü'.repeat(482)}`;
    const payload = toPushPayload({
      ...PAYLOAD,
      title: '😀'.repeat(LIMITS.title),
      message: '😀'.repeat(LIMITS.message),
      channel: '😀'.repeat(LIMITS.channelName),
      notificationId: 9,
      channelId: 'c1',
      url,
    });
    const bytes = new TextEncoder().encode(JSON.stringify(payload)).length;
    assert.ok(bytes <= MAX_PUSH_PAYLOAD_BYTES, `${bytes} bytes`);
    assert.ok(bytes > MAX_PUSH_PAYLOAD_BYTES - 8, 'keeps as much of the message as fits');
    assert.equal(payload.url, url);
    assert.ok(payload.message.endsWith('…'));
  });

  it('never splits a multi-byte character', () => {
    const payload = toPushPayload({ ...PAYLOAD, message: '😀'.repeat(LIMITS.pushMessage + 1) });
    assert.equal(payload.message.includes('\ufffd'), false);
  });
});

describe('WebPushSender', () => {
  it('counts accepted deliveries and drops subscriptions the push service reports gone', async () => {
    const live = createSubscription('https://push.example/live');
    const gone = createSubscription('https://push.example/gone');
    const store = new FakeStore([live, gone]);
    const transport: typeof fetch = async (input) =>
      new Response(null, { status: String(input).endsWith('/gone') ? 410 : 201 });

    const sender = new WebPushSender(store, createVapid(), transport);

    assert.equal(await sender.send(PAYLOAD), 1);
    assert.deepEqual(store.deleted, [gone.endpoint]);
  });

  it('leaves the excluded endpoint out of the push', async () => {
    const mine = createSubscription('https://push.example/mine');
    const other = createSubscription('https://push.example/other');
    const reached: string[] = [];
    const transport: typeof fetch = async (input) => {
      reached.push(String(input));
      return new Response(null, { status: 201 });
    };

    const sender = new WebPushSender(new FakeStore([mine, other]), createVapid(), transport);

    assert.equal(await sender.send(PAYLOAD, { except: mine.endpoint }), 1);
    assert.deepEqual(reached, [other.endpoint]);
  });

  it('keeps a subscription after a transient failure', async () => {
    const flaky = createSubscription('https://push.example/flaky');
    const store = new FakeStore([flaky]);
    const transport: typeof fetch = async () => new Response(null, { status: 503 });

    const sender = new WebPushSender(store, createVapid(), transport);

    assert.equal(await sender.send(PAYLOAD), 0);
    assert.deepEqual(store.deleted, []);
  });

  it('survives a transport that throws', async () => {
    const target = createSubscription('https://push.example/down');
    const transport: typeof fetch = async () => {
      throw new Error('network down');
    };

    const sender = new WebPushSender(new FakeStore([target]), createVapid(), transport);

    assert.equal(await sender.send(PAYLOAD), 0);
  });

  it('aborts a stalled push endpoint after the timeout without deleting the subscription', async () => {
    const slow = createSubscription('https://push.example/slow');
    const store = new FakeStore([slow]);
    const transport: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        const signal = init?.signal;
        assert.ok(signal instanceof AbortSignal);
        // AbortSignal.timeout does not keep the event loop alive on every Node version.
        const keepAlive = setTimeout(() => {}, 5_000);
        signal.addEventListener(
          'abort',
          () => {
            clearTimeout(keepAlive);
            reject(signal.reason);
          },
          { once: true },
        );
      });

    const sender = new WebPushSender(store, createVapid(), transport, 20);

    assert.equal(await sender.send(PAYLOAD), 0);
    assert.deepEqual(store.deleted, []);
  });

  it('calls the global fetch without a receiver, as Workers require', async () => {
    const target = createSubscription('https://push.example/default');
    const originalFetch = globalThis.fetch;
    let receivers = 0;
    globalThis.fetch = async function (this: typeof globalThis | undefined) {
      if (this !== undefined && this !== globalThis) receivers += 1;
      return new Response(null, { status: 201 });
    };

    try {
      const sender = new WebPushSender(new FakeStore([target]), createVapid());
      assert.equal(await sender.send(PAYLOAD), 1);
      assert.equal(receivers, 0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
