import type { MessagePage, SendBody } from '../shared/schemas.ts';

type NodeWebSocketInit = { headers: Record<string, string> };

// The DOM typings omit the second argument that Node's built-in WebSocket accepts.
const NodeWebSocket = WebSocket as unknown as new (
  url: string,
  init: NodeWebSocketInit,
) => WebSocket;

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function failureDetail(res: Response): Promise<string> {
  if (res.status === 401) return 'invalid or revoked API key';
  if (res.status === 429) return 'rate limited';
  return (await res.text()).trim().slice(0, 300);
}

type RequestOptions = { method?: 'POST'; headers?: Record<string, string>; body?: string };

export type PageQuery = { before?: number; after?: number; limit: number };
export type PageFetcher = (query: PageQuery) => Promise<MessagePage>;

export class PopApi {
  private readonly base: string;
  private readonly key: string;

  constructor(base: string, key: string) {
    this.base = base;
    this.key = key;
  }

  async page(query: PageQuery): Promise<MessagePage> {
    const params = new URLSearchParams({ limit: String(query.limit) });
    if (query.before !== undefined) params.set('before', String(query.before));
    if (query.after !== undefined) params.set('after', String(query.after));
    const res = await this.request(`/api/messages?${params}`);
    if (!res.ok) throw new ApiError(res.status, await failureDetail(res));
    return (await res.json()) as MessagePage;
  }

  // Returns the new message's id.
  async send(body: SendBody): Promise<number> {
    const res = await this.request('/api/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.status !== 201) {
      throw new ApiError(res.status, `send failed (${res.status}): ${await failureDetail(res)}`);
    }
    return ((await res.json()) as { id: number }).id;
  }

  openStream(): WebSocket {
    const url = `${this.base.replace(/^http/, 'ws')}/api/messages/stream`;
    return new NodeWebSocket(url, { headers: this.headers() });
  }

  private async request(path: string, init: RequestOptions = {}): Promise<Response> {
    try {
      return await fetch(`${this.base}${path}`, {
        ...init,
        headers: { ...this.headers(), ...init.headers },
      });
    } catch (e) {
      throw new Error(`cannot reach ${this.base}: ${(e as Error).message}`);
    }
  }

  private headers(): Record<string, string> {
    return { Authorization: `Bearer ${this.key}` };
  }
}
