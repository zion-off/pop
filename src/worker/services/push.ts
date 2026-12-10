import { buildPushPayload, type VapidKeys } from '@block65/webcrypto-web-push';
import { LIMITS } from '../../shared/limits.ts';
import type { PushPayload } from '../../shared/push.ts';
import type { StoredSubscription } from '../repositories/subscriptions.ts';

const GONE_STATUSES: readonly number[] = [404, 410];
const TTL_SECONDS = 24 * 60 * 60;

export type PushOptions = { except?: string };

export interface PushSender {
  send(payload: PushPayload, options?: PushOptions): Promise<number>;
}

export interface SubscriptionStore {
  list(): Promise<StoredSubscription[]>;
  delete(endpoint: string): Promise<void>;
}

// The push service rejects payloads over about 4 KB, so long text is cut for the
// push only. The stored notification keeps the full text.
export function toPushPayload(payload: PushPayload): PushPayload {
  return {
    ...payload,
    title: truncate(payload.title, LIMITS.pushTitle),
    message: truncate(payload.message, LIMITS.pushMessage),
  };
}

function truncate(value: string, maxCharacters: number): string {
  const characters = Array.from(value);
  return characters.length <= maxCharacters
    ? value
    : `${characters.slice(0, maxCharacters - 1).join('')}…`;
}

export class WebPushSender implements PushSender {
  private readonly subscriptions: SubscriptionStore;
  private readonly vapid: VapidKeys;
  private readonly transport: typeof fetch;

  // The default wraps the global fetch, because Workers throw "Illegal
  // invocation" when fetch is called as a method of another object.
  constructor(
    subscriptions: SubscriptionStore,
    vapid: VapidKeys,
    transport: typeof fetch = (input, init) => fetch(input, init),
  ) {
    this.subscriptions = subscriptions;
    this.vapid = vapid;
    this.transport = transport;
  }

  // Returns how many devices the push service accepted the message for.
  async send(payload: PushPayload, { except }: PushOptions = {}): Promise<number> {
    const body = JSON.stringify(toPushPayload(payload));
    const targets = (await this.subscriptions.list()).filter(
      (target) => target.endpoint !== except,
    );
    const outcomes = await Promise.all(targets.map((target) => this.deliver(target, body)));
    return outcomes.filter(Boolean).length;
  }

  private async deliver(target: StoredSubscription, body: string): Promise<boolean> {
    try {
      const request = await buildPushPayload(
        { data: body, options: { ttl: TTL_SECONDS, urgency: 'high' } },
        {
          endpoint: target.endpoint,
          expirationTime: null,
          keys: { p256dh: target.p256dh, auth: target.auth },
        },
        this.vapid,
      );
      const response = await this.transport(target.endpoint, request);
      if (GONE_STATUSES.includes(response.status)) {
        await this.subscriptions.delete(target.endpoint);
        return false;
      }
      if (!response.ok) console.error('push rejected', response.status, await response.text());
      return response.ok;
    } catch (error) {
      console.error('push failed', error instanceof Error ? error.message : 'unknown error');
      return false;
    }
  }
}
