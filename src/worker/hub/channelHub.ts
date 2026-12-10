import { DurableObject } from 'cloudflare:workers';
import type { StoredNotification } from '../../shared/schemas.ts';
import type { Bindings } from '../env.ts';

const PING = 'ping';
const PONG = 'pong';
const NORMAL_CLOSURE = 1000;
const INTERNAL_ERROR = 1011;

// One instance per channel. It only holds the open listener sockets: messages
// live in D1. The Hibernation API lets the object leave memory while the
// sockets stay connected, and the client's ping is answered without waking it.
export class ChannelHub extends DurableObject<Bindings> {
  constructor(ctx: DurableObjectState, env: Bindings) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected a WebSocket upgrade', { status: 426 });
    }
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    console.log('hub listener connected', { listeners: this.ctx.getWebSockets().length });
    return new Response(null, { status: 101, webSocket: client });
  }

  broadcast(message: StoredNotification): number {
    const payload = JSON.stringify(message);
    let delivered = 0;
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(payload);
        delivered += 1;
      } catch (error) {
        console.error('hub send failed', error instanceof Error ? error.message : 'unknown error');
        socket.close(INTERNAL_ERROR, 'send failed');
      }
    }
    console.log('hub broadcast', { id: message.id, delivered });
    return delivered;
  }

  override webSocketMessage(): void {}

  override webSocketClose(socket: WebSocket, code: number): void {
    socket.close(NORMAL_CLOSURE, 'closing');
    console.log('hub listener disconnected', { code });
  }

  override webSocketError(socket: WebSocket, error: unknown): void {
    console.error('hub socket error', error instanceof Error ? error.message : 'unknown error');
    socket.close(INTERNAL_ERROR, 'socket error');
  }
}
