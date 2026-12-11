import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { describe, it } from 'node:test';
import { join } from 'node:path';
import type { StoredNotification } from '../src/shared/schemas.ts';
import { Subscription } from '../src/cli/subscription.ts';
import { fakeApi } from './support/fakeStream.ts';

const message: StoredNotification = {
  id: 1,
  channelId: 'c1',
  channelName: 'agent',
  title: 'Deploy',
  message: 'done',
  url: null,
  replyTo: null,
  action: null,
  createdAt: 1,
};

const STOP_SCRIPT = join(import.meta.dirname, 'support', 'stopSubscription.ts');
// Well under the first reconnect backoff of a second.
const PROMPT_EXIT_MS = 600;

function exitTime(scenario: string): number {
  const started = Date.now();
  const result = spawnSync(process.execPath, [STOP_SCRIPT, scenario]);
  assert.equal(result.status, 0, result.stderr.toString());
  return Date.now() - started;
}

describe('Subscription', () => {
  it('catches up once connected, then passes on what the stream delivers', async () => {
    const { api, sockets } = fakeApi();
    const events: string[] = [];
    const subscription = new Subscription(api, {
      catchUp: async () => {
        events.push('catch up');
        return [{ ...message, id: 0 }];
      },
      receive: (received) => events.push(`receive ${received.id}`),
    });
    subscription.start();
    await subscription.connected;
    sockets[0]?.deliver(message);
    subscription.stop();
    assert.deepEqual(events, ['catch up', 'receive 0', 'receive 1']);
  });

  it('fails at once when the first connection cannot open', async () => {
    const { api } = fakeApi('fail');
    const subscription = new Subscription(api, { catchUp: async () => [], receive: () => {} });
    subscription.start();
    await assert.rejects(subscription.failed, /cannot open stream/);
  });

  it('lets the process exit as soon as it is stopped', () => {
    assert.ok(exitTime('connected') < PROMPT_EXIT_MS);
  });

  it('lets the process exit when stopped while waiting to reconnect', () => {
    assert.ok(exitTime('backoff') < PROMPT_EXIT_MS);
  });
});
