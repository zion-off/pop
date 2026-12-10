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

function service() {
  const saved: ChannelSettings[] = [];
  const channels = {
    find: async () => existing,
    update: async (_id: string, settings: ChannelSettings) => {
      saved.push(settings);
      return true;
    },
  };
  const keys = { groupedByChannel: async () => new Map<string, never[]>() };
  const settings = { getDefaultRetentionDays: async () => 30 };
  const instance = new ChannelService(channels as never, keys as never, settings as never, {
    disconnect: async () => {},
  });
  return { instance, saved };
}

describe('ChannelService.update', () => {
  it('turns push off and keeps the other settings', async () => {
    const { instance, saved } = service();
    const channel: Channel = await instance.update('c1', { pushEnabled: false });
    assert.deepEqual(saved, [{ name: 'deploys', retentionDays: 7, pushEnabled: false }]);
    assert.equal(channel.name, 'deploys');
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
});
