import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PushPayload } from '../src/shared/push.ts';
import type { StoredNotification } from '../src/shared/schemas.ts';
import type { NewNotification } from '../src/worker/repositories/notifications.ts';
import type { PushOptions } from '../src/worker/services/push.ts';
import { NotificationService } from '../src/worker/services/notifications.ts';

const STORED: StoredNotification = {
  id: 7,
  channelId: 'c1',
  channelName: 'deploys',
  title: 'Build',
  message: 'done',
  url: null,
  replyTo: null,
  action: null,
  createdAt: 1,
};

function setup({ channelGone = false, channelPush = true } = {}) {
  const stored: NewNotification[] = [];
  const pushed: PushPayload[] = [];
  const excluded: (string | undefined)[] = [];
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
    send: async (payload: PushPayload, options?: PushOptions) => {
      pushed.push(payload);
      excluded.push(options?.except);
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
      id === 'c1' ? { channelId: 'c1', channelName: 'deploys', pushEnabled: channelPush } : null,
  };
  const service = new NotificationService(
    notifications as never,
    settings as never,
    sender,
    broadcaster,
    channels,
  );
  return { service, stored, pushed, excluded, broadcast };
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
    const result = await service.send(channel(true), {
      title: undefined,
      message: 'done',
      url: undefined,
    });
    assert.deepEqual(result, { id: 42, delivered: 3 });
    assert.equal(stored.length, 1);
    assert.deepEqual(pushed, [
      {
        title: 'deploys',
        message: 'done',
        channel: 'deploys',
        channelId: 'c1',
        notificationId: 42,
      },
    ]);
    assert.equal(broadcast.length, 1);
  });

  it('stores and broadcasts but does not push when the sender opts out', async () => {
    const { service, stored, pushed, broadcast } = setup();
    const result = await service.send(channel(true), {
      title: undefined,
      message: 'quiet',
      url: undefined,
      push: false,
    });
    assert.deepEqual(result, { id: 42, delivered: 0 });
    assert.equal(stored.length, 1);
    assert.equal(pushed.length, 0);
    assert.equal(broadcast.length, 1);
  });

  it('does not let a request force push on for a channel with push off', async () => {
    const { service, pushed } = setup();
    const result = await service.send(channel(false), {
      title: undefined,
      message: 'x',
      url: undefined,
      push: true,
    });
    assert.equal(result.delivered, 0);
    assert.equal(pushed.length, 0);
  });

  it('stores, pushes and broadcasts the link a message carries', async () => {
    const { service, stored, pushed, broadcast } = setup();
    const url = 'https://ci.example/runs/9';
    await service.send(channel(true), { title: undefined, message: 'failed', url });
    assert.equal(stored[0]?.url, url);
    assert.equal(pushed[0]?.url, url);
    assert.equal(broadcast[0]?.url, url);
  });

  it('stores a message without a link as null and leaves it out of the push', async () => {
    const { service, stored, pushed, broadcast } = setup();
    await service.send(channel(true), { title: undefined, message: 'done', url: undefined });
    assert.equal(stored[0]?.url, null);
    assert.equal('url' in (pushed[0] ?? {}), false);
    assert.equal(broadcast[0]?.url, null);
  });

  it('still stores and broadcasts but sends no push when push is off', async () => {
    const { service, stored, pushed, broadcast } = setup();
    const result = await service.send(channel(false), {
      title: 'Build',
      message: 'done',
      url: undefined,
    });
    assert.deepEqual(result, { id: 42, delivered: 0 });
    assert.equal(stored.length, 1);
    assert.deepEqual(pushed, []);
    assert.equal(broadcast[0]?.id, 42);
    assert.equal(broadcast[0]?.title, 'Build');
  });

  it('pushes a message sent from the app to every device but the sender', async () => {
    const { service, stored, pushed, excluded, broadcast } = setup();
    const result = await service.sendFromApp(
      'c1',
      { title: undefined, message: 'hi', url: undefined },
      'https://push.example/mine',
    );
    assert.deepEqual(result, { id: 42, delivered: 3 });
    assert.equal(stored[0]?.title, 'deploys');
    assert.equal(pushed.length, 1);
    assert.deepEqual(excluded, ['https://push.example/mine']);
    assert.equal(broadcast[0]?.message, 'hi');
  });

  it('does not push a message sent from the app when the channel push is off', async () => {
    const { service, pushed } = setup({ channelPush: false });
    const result = await service.sendFromApp('c1', {
      title: undefined,
      message: 'hi',
      url: undefined,
    });
    assert.deepEqual(result, { id: 42, delivered: 0 });
    assert.deepEqual(pushed, []);
  });

  it('does not push a message sent from the app when the sender opts out', async () => {
    const { service, stored, pushed, broadcast } = setup();
    const result = await service.sendFromApp(
      'c1',
      { message: 'hi', push: false },
      'https://push.example/mine',
    );
    assert.deepEqual(result, { id: 42, delivered: 0 });
    assert.equal(stored.length, 1);
    assert.deepEqual(pushed, []);
    assert.equal(broadcast.length, 1);
  });

  it('rejects a message sent from the app to an unknown channel', async () => {
    const { service, stored } = setup();
    await assert.rejects(
      service.sendFromApp('missing', { title: undefined, message: 'hi', url: undefined }),
      {
        status: 404,
      },
    );
    assert.deepEqual(stored, []);
  });

  it('rejects a send when the channel is deleted before the insert', async () => {
    const { service, pushed, broadcast } = setup({ channelGone: true });
    await assert.rejects(
      service.send(channel(true), { title: undefined, message: 'hi', url: undefined }),
      {
        status: 404,
      },
    );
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

describe('NotificationService asks and replies', () => {
  it('stores an ask that closes after closesIn seconds', async () => {
    const { service, stored } = setup();
    const before = Date.now();
    await service.send(channel(true), {
      message: 'Ship v2?',
      ask: { options: ['Approve', 'Reject'], closesIn: 600 },
    });
    const action = stored[0]?.action;
    assert.equal(action?.type, 'ask');
    assert.deepEqual(action.options, ['Approve', 'Reject']);
    assert.ok(action.closesAt !== undefined && action.closesAt >= before + 600_000);
  });

  it('leaves an ask’s link out of its push, so a tap opens the card', async () => {
    const { service, stored, pushed, broadcast } = setup();
    const url = 'https://ci.example/runs/9';
    await service.send(channel(true), { message: 'Ship?', url, ask: { options: ['Yes'] } });
    assert.equal(stored[0]?.url, url);
    assert.equal('url' in (pushed[0] ?? {}), false);
    assert.equal(broadcast[0]?.url, url);
  });

  it('stores a plain reply with the message it replies to', async () => {
    const { service, stored } = setup();
    await service.sendFromApp('c1', { message: 'on it', replyTo: 7 });
    assert.equal(stored[0]?.replyTo, 7);
  });
});
