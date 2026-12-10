import type { StoredNotification } from '../../shared/schemas.ts';
import type { ChannelHub } from '../hub/channelHub.ts';
import type { AuthenticatedKey } from '../repositories/apiKeys.ts';

export interface MessageBroadcaster {
  broadcast(channelId: string, message: StoredNotification): Promise<number>;
}

export interface ListenerGateway {
  connect(channel: AuthenticatedKey, request: Request): Promise<Response>;
}

export class ChannelHubClient implements MessageBroadcaster, ListenerGateway {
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
    return this.hub(channel.channelId).fetch(request);
  }

  private hub(channelId: string): DurableObjectStub<ChannelHub> {
    return this.hubs.get(this.hubs.idFromName(channelId));
  }
}
