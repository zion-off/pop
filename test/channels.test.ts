import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Channel } from '../src/shared/schemas.ts';
import type { ChannelSettings } from '../src/worker/repositories/channels.ts';
import { ChannelService } from '../src/worker/services/channels.ts';

const existing = {
  id: 'c1',
  name: 'deploys',
  retentionDays: 7,
  pushEnabled: true,
  createdAt: 1,
  notificationCount: 0,
};

function service({ exists = true } = {}) {
  const saved: ChannelSettings[] = [];
  let findCalls = 0;
  let listByChannelCalls = 0;
  const channels = {
    findSettings: async () =>
      exists
        ? {
            name: existing.name,
            retentionDays: existing.retentionDays,
            pushEnabled: existing.pushEnabled,
          }
        : null,
    findRef: async () =>
      exists
        ? { channelId: existing.id, channelName: existing.name, pushEnabled: existing.pushEnabled }
        : null,
    find: async () => {
      findCalls += 1;
      return exists ? existing : null;
    },
    update: async (_id: string, settings: ChannelSettings) => {
      saved.push(settings);
      return true;
    },
  };
  const keys = {
    listByChannel: async () => {
      listByChannelCalls += 1;
      return [];
    },
    issue: async (channelId: string) => ({ id: `k-${channelId}`, key: 'pop_secret' }),
  };
  const settings = { getDefaultRetentionDays: async () => 30 };
  const instance = new ChannelService(channels as never, keys as never, settings as never, {
    disconnect: async () => {},
  });
  return {
    instance,
    saved,
    counts: () => ({ findCalls, listByChannelCalls }),
  };
}

describe('ChannelService.update', () => {
  it('turns push off and keeps the other settings', async () => {
    const { instance, saved, counts } = service();
    const channel: Channel = await instance.update('c1', { pushEnabled: false });
    assert.deepEqual(saved, [{ name: 'deploys', retentionDays: 7, pushEnabled: false }]);
    assert.equal(channel.name, 'deploys');
    assert.deepEqual(counts(), { findCalls: 1, listByChannelCalls: 1 });
  });

  it('keeps push as it was when only the name changes', async () => {
    const { instance, saved } = service();
    await instance.update('c1', { name: 'releases' });
    assert.deepEqual(saved, [{ name: 'releases', retentionDays: 7, pushEnabled: true }]);
  });

  it('clears the retention when it is set to null', async () => {
    const { instance, saved } = service();
    await instance.update('c1', { retentionDays: null });
    assert.equal(saved[0]?.retentionDays, null);
  });

  it('rejects an update for a missing channel without reading full channel or keys', async () => {
    const { instance, counts } = service({ exists: false });
    await assert.rejects(instance.update('missing', { name: 'x' }), { status: 404 });
    assert.deepEqual(counts(), { findCalls: 0, listByChannelCalls: 0 });
  });
});

describe('ChannelService.createKey', () => {
  it('issues a key using findRef without loading full channel details or keys', async () => {
    const { instance, counts } = service();
    const issued = await instance.createKey('c1');
    assert.equal(issued.id, 'k-c1');
    assert.deepEqual(counts(), { findCalls: 0, listByChannelCalls: 0 });
  });

  it('rejects a key for a missing channel', async () => {
    const { instance } = service({ exists: false });
    await assert.rejects(instance.createKey('missing'), { status: 404 });
  });
});
