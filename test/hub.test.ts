import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { StoredNotification } from '../src/shared/schemas.ts';
import { KEY_ID_HEADER } from '../src/worker/hub/protocol.ts';
import { ChannelHubClient } from '../src/worker/services/hub.ts';

const message: StoredNotification = {
  id: 7,
  channelId: 'c1',
  channelName: 'deploys',
  title: 'deploys',
  message: 'done',
  url: null,
  replyTo: null,
  action: null,
  createdAt: 1,
};

function namespace(stub: object) {
  const names: string[] = [];
  const hubs = {
    idFromName: (name: string) => {
      names.push(name);
      return name;
    },
    get: () => stub,
  };
  return { hubs: hubs as never, names };
}

describe('ChannelHubClient', () => {
  it('broadcasts to the hub named after the channel id', async () => {
    const received: StoredNotification[] = [];
    const { hubs, names } = namespace({
      broadcast: async (m: StoredNotification) => {
        received.push(m);
        return 2;
      },
    });
    const delivered = await new ChannelHubClient(hubs).broadcast('c1', message);
    assert.equal(delivered, 2);
    assert.deepEqual(received, [message]);
    assert.deepEqual(names, ['c1']);
  });

  it('reports zero deliveries instead of throwing when the hub fails', async () => {
    const { hubs } = namespace({
      broadcast: async () => {
        throw new Error('hub down');
      },
    });
    const originalError = console.error;
    console.error = () => {};
    try {
      assert.equal(await new ChannelHubClient(hubs).broadcast('c1', message), 0);
    } finally {
      console.error = originalError;
    }
  });

  it('forwards the upgrade request to the key channel hub', async () => {
    const request = new Request('https://pop.test/api/messages/stream');
    const response = new Response(null, { status: 200 });
    const forwarded: Request[] = [];
    const { hubs, names } = namespace({
      fetch: async (r: Request) => {
        forwarded.push(r);
        return response;
      },
    });
    const channel = { keyId: 'k1', channelId: 'c9', channelName: 'deploys', pushEnabled: true };
    assert.equal(await new ChannelHubClient(hubs).connect(channel, request), response);
    assert.equal(forwarded.length, 1);
    assert.equal(forwarded[0]?.url, request.url);
    assert.equal(forwarded[0]?.headers.get(KEY_ID_HEADER), 'k1');
    assert.deepEqual(names, ['c9']);
  });

  it('asks the channel hub to disconnect a key or the whole channel', async () => {
    const closed: (string | null)[] = [];
    const { hubs, names } = namespace({
      disconnect: async (keyId: string | null) => {
        closed.push(keyId);
        return 1;
      },
    });
    const client = new ChannelHubClient(hubs);
    await client.disconnect('c1', 'k1');
    await client.disconnect('c1', null);
    assert.deepEqual(closed, ['k1', null]);
    assert.deepEqual(names, ['c1', 'c1']);
  });

  it('does not throw when the hub cannot disconnect', async () => {
    const { hubs } = namespace({
      disconnect: async () => {
        throw new Error('hub down');
      },
    });
    const originalError = console.error;
    console.error = () => {};
    try {
      await new ChannelHubClient(hubs).disconnect('c1', 'k1');
    } finally {
      console.error = originalError;
    }
  });
});
