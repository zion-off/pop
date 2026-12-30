import { buildPushPayload, type VapidKeys } from '@block65/webcrypto-web-push';
import { LIMITS } from '../../shared/limits.ts';
import type { PushPayload } from '../../shared/push.ts';
import { encodePushMessage, type PushMessage } from '../../shared/pushMessage.ts';
import type { StoredSubscription } from '../repositories/subscriptions.ts';

const GONE_STATUSES: readonly number[] = [404, 410];
const TTL_SECONDS = 24 * 60 * 60;
const DEFAULT_TIMEOUT_MS = 5_000;

export type PushOptions = { except?: string };

export interface PushSender {
  send(payload: PushPayload, options?: PushOptions): Promise<number>;
}

export interface SubscriptionStore {
  list(): Promise<StoredSubscription[]>;
  delete(endpoint: string): Promise<void>;
}

// The most UTF-8 bytes of JSON a push can carry. A push service only has to accept 4096 bytes, and
// the encryption adds an 86-byte header plus 17 for the padding delimiter and the GCM tag. Past it,
// the push library throws and the push is lost.
export const MAX_PUSH_PAYLOAD_BYTES = 4096 - 86 - 17;

const encoder = new TextEncoder();

function messageBytes(message: PushMessage): number {
  return encoder.encode(JSON.stringify(message)).length;
}

// Long text is cut for the push only, and the stored notification keeps the full text. The
// character limits keep most pushes small. Text that is mostly multi-byte characters, or a long
// link, can still overflow, so the message is then cut further until the whole push fits. The
// link stays whole, since a tap opens it.
export function toPushMessage(payload: PushPayload, appOrigin: string): PushMessage {
  const fits = (candidate: PushPayload) =>
    messageBytes(encodePushMessage(candidate, appOrigin)) <= MAX_PUSH_PAYLOAD_BYTES;
  const cut = {
    ...payload,
    title: truncate(payload.title, LIMITS.pushTitle),
    message: truncate(payload.message, LIMITS.pushMessage),
  };
  return encodePushMessage(fits(cut) ? cut : fitMessage(cut, fits), appOrigin);
}

// The longest cut of the message that fits, found by binary search over its length in characters.
// One character always fits: the title and link limits add up to far less than the budget, even
// with the link sent twice, as where a tap goes and in the notification's data.
function fitMessage(payload: PushPayload, fits: (candidate: PushPayload) => boolean): PushPayload {
  const withMessage = (characters: number) => ({
    ...payload,
    message: truncate(payload.message, characters),
  });
  let fitting = 1;
  let overflows = Array.from(payload.message).length;
  while (overflows - fitting > 1) {
    const middle = Math.floor((fitting + overflows) / 2);
    if (fits(withMessage(middle))) fitting = middle;
    else overflows = middle;
  }
  return withMessage(fitting);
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
  private readonly appOrigin: string;
  private readonly transport: typeof fetch;
  private readonly timeoutMs: number;

  // The default wraps the global fetch, because Workers throw "Illegal
  // invocation" when fetch is called as a method of another object.
  constructor(
    subscriptions: SubscriptionStore,
    vapid: VapidKeys,
    appOrigin: string,
    transport: typeof fetch = (input, init) => fetch(input, init),
    timeoutMs: number = DEFAULT_TIMEOUT_MS,
  ) {
    this.subscriptions = subscriptions;
    this.vapid = vapid;
    this.appOrigin = appOrigin;
    this.transport = transport;
    this.timeoutMs = timeoutMs;
  }

  // Returns how many devices the push service accepted the message for.
  async send(payload: PushPayload, { except }: PushOptions = {}): Promise<number> {
    const body = JSON.stringify(toPushMessage(payload, this.appOrigin));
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
      const response = await this.transport(target.endpoint, {
        ...request,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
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
