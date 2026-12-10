import type { StoredNotification } from '../../shared/schemas.ts';
import type { ChannelHub } from '../hub/channelHub.ts';
import { KEY_ID_HEADER } from '../hub/protocol.ts';
import type { AuthenticatedKey } from '../repositories/apiKeys.ts';

export interface MessageBroadcaster {
  broadcast(channelId: string, message: StoredNotification): Promise<number>;
}

export interface ListenerGateway {
  connect(channel: AuthenticatedKey, request: Request): Promise<Response>;
}

export interface ListenerDisconnector {
  // A null keyId closes every listener of the channel.
  disconnect(channelId: string, keyId: string | null): Promise<void>;
}

export class ChannelHubClient implements MessageBroadcaster, ListenerGateway, ListenerDisconnector {
  private readonly hubs: DurableObjectNamespace<ChannelHub>;

  constructor(hubs: DurableObjectNamespace<ChannelHub>) {
    this.hubs = hubs;
  }

  // Never throws: the message is already stored, so a failing hub must not fail the send.
  async broadcast(channelId: string, message: StoredNotification): Promise<number> {
    try {
      return await this.hub(channelId).broadcast(message);
    } catch (error) {
      console.error('hub broadcast failed', {
        channelId,
        id: message.id,
        error: error instanceof Error ? error.message : 'unknown error',
      });
      return 0;
    }
  }

  connect(channel: AuthenticatedKey, request: Request): Promise<Response> {
    console.log('hub connect', { channel: channel.channelName, keyId: channel.keyId });
    const forwarded = new Request(request);
    forwarded.headers.set(KEY_ID_HEADER, channel.keyId);
    return this.hub(channel.channelId).fetch(forwarded);
  }

  // Never throws: the key or channel is already gone, so a failing hub must not fail the request.
  async disconnect(channelId: string, keyId: string | null): Promise<void> {
    try {
      const closed = await this.hub(channelId).disconnect(keyId);
      console.log('hub disconnect', { channelId, keyId, closed });
    } catch (error) {
      console.error('hub disconnect failed', {
        channelId,
        keyId,
        error: error instanceof Error ? error.message : 'unknown error',
      });
    }
  }

  private hub(channelId: string): DurableObjectStub<ChannelHub> {
    return this.hubs.get(this.hubs.idFromName(channelId));
  }
}
