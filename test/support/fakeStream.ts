import type { PopApi } from '../../src/cli/api.ts';
import type { MessagePage, StoredNotification } from '../../src/shared/schemas.ts';

const OPEN = 1;
const CLOSED = 3;

// A WebSocket the test drives: it opens or fails when told to, and delivers messages on demand.
export class FakeSocket extends EventTarget {
  readyState = 0;

  open(): void {
    this.readyState = OPEN;
    this.dispatchEvent(new Event('open'));
  }

  fail(): void {
    this.dispatchEvent(new Event('error'));
  }

  deliver(message: StoredNotification): void {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(message) }));
  }

  send(): void {}

  close(code = 1000): void {
    if (this.readyState === CLOSED) return;
    this.readyState = CLOSED;
    this.dispatchEvent(Object.assign(new Event('close'), { code, reason: '' }));
  }
}

// A PopApi whose streams open, or fail, as soon as they are asked for, and whose history is empty.
export function fakeApi(connects: 'open' | 'fail' = 'open') {
  const sockets: FakeSocket[] = [];
  const api = {
    openStream() {
      const socket = new FakeSocket();
      sockets.push(socket);
      queueMicrotask(() => (connects === 'open' ? socket.open() : socket.fail()));
      return socket as unknown as WebSocket;
    },
    page: async (): Promise<MessagePage> => ({ items: [], next: null }),
  };
  return { api: api as unknown as PopApi, sockets };
}
