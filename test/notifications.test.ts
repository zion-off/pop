import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PushPayload } from '../src/shared/push.ts';
import type { StoredNotification } from '../src/shared/schemas.ts';
import type { NewNotification } from '../src/worker/repositories/notifications.ts';
import { NotificationService } from '../src/worker/services/notifications.ts';

const STORED: StoredNotification = {
  id: 7,
  channelId: 'c1',
  channelName: 'deploys',
  title: 'Build',
  message: 'done',
  createdAt: 1,
};

function setup({ channelGone = false } = {}) {
  const stored: NewNotification[] = [];
  const pushed: PushPayload[] = [];
  const broadcast: StoredNotification[] = [];
  const notifications = {
    insert: async (notification: NewNotification) => {
      if (channelGone) return null;
      stored.push(notification);
      return 42;
    },
    find: async (id: number, _now: number, defaultRetentionDays: number) => {
      assert.equal(defaultRetentionDays, 30);
      return id === STORED.id ? STORED : null;
    },
  };
  const settings = { getDefaultRetentionDays: async () => 30 };
  const sender = {
    send: async (payload: PushPayload) => {
      pushed.push(payload);
      return 3;
    },
  };
  const broadcaster = {
    broadcast: async (_channelId: string, message: StoredNotification) => {
      broadcast.push(message);
      return 1;
    },
  };
  const channels = {
    findRef: async (id: string) =>
      id === 'c1' ? { channelId: 'c1', channelName: 'deploys' } : null,
  };
  const service = new NotificationService(
    notifications as never,
    settings as never,
    sender,
    broadcaster,
    channels,
  );
  return { service, stored, pushed, broadcast };
}

const channel = (pushEnabled: boolean) => ({
  keyId: 'k1',
  channelId: 'c1',
  channelName: 'deploys',
  pushEnabled,
});

describe('NotificationService.send', () => {
  it('stores, pushes and broadcasts when push is on', async () => {
    const { service, stored, pushed, broadcast } = setup();
    const result = await service.send(channel(true), { title: undefined, message: 'done' });
    assert.deepEqual(result, { id: 42, delivered: 3 });
    assert.equal(stored.length, 1);
    assert.deepEqual(pushed, [
      { title: 'deploys', message: 'done', channel: 'deploys', notificationId: 42 },
    ]);
    assert.equal(broadcast.length, 1);
  });

  it('still stores and broadcasts but sends no push when push is off', async () => {
    const { service, stored, pushed, broadcast } = setup();
    const result = await service.send(channel(false), { title: 'Build', message: 'done' });
    assert.deepEqual(result, { id: 42, delivered: 0 });
    assert.equal(stored.length, 1);
    assert.deepEqual(pushed, []);
    assert.equal(broadcast[0]?.id, 42);
    assert.equal(broadcast[0]?.title, 'Build');
  });

  it('stores and broadcasts a message sent from the app without pushing', async () => {
    const { service, stored, pushed, broadcast } = setup();
    const result = await service.sendFromApp('c1', { title: undefined, message: 'hi' });
    assert.deepEqual(result, { id: 42, delivered: 0 });
    assert.equal(stored[0]?.title, 'deploys');
    assert.deepEqual(pushed, []);
    assert.equal(broadcast[0]?.message, 'hi');
  });

  it('rejects a message sent from the app to an unknown channel', async () => {
    const { service, stored } = setup();
    await assert.rejects(service.sendFromApp('missing', { title: undefined, message: 'hi' }), {
      status: 404,
    });
    assert.deepEqual(stored, []);
  });

  it('rejects a send when the channel is deleted before the insert', async () => {
    const { service, pushed, broadcast } = setup({ channelGone: true });
    await assert.rejects(service.send(channel(true), { title: undefined, message: 'hi' }), {
      status: 404,
    });
    assert.deepEqual(pushed, []);
    assert.deepEqual(broadcast, []);
  });
});

describe('NotificationService.get', () => {
  it('returns a stored notification', async () => {
    const { service } = setup();
    assert.deepEqual(await service.get(7), STORED);
  });

  it('rejects a notification that is gone or expired', async () => {
    const { service } = setup();
    await assert.rejects(service.get(8), { status: 404 });
  });
});
