import type { StoredNotification } from '../shared/schemas.ts';
import { LIMITS } from '../shared/limits.ts';
import type { PageFetcher } from './api.ts';

export type TailCount = number | 'all';

// Pages backwards from the newest message until `count` are collected, and
// returns them oldest first.
export async function fetchTail(
  page: PageFetcher,
  count: TailCount,
): Promise<StoredNotification[]> {
  const collected: StoredNotification[] = [];
  let before: number | undefined;
  while (count === 'all' || collected.length < count) {
    const wanted = count === 'all' ? LIMITS.maxMessagePage : count - collected.length;
    const result = await page({ before, limit: Math.min(LIMITS.maxMessagePage, wanted) });
    collected.push(...result.items);
    if (result.next === null) break;
    before = result.next;
  }
  return collected.reverse();
}

// Pages forwards through every message newer than `after`, oldest first.
export async function fetchAfter(page: PageFetcher, after: number): Promise<StoredNotification[]> {
  const collected: StoredNotification[] = [];
  let cursor = after;
  for (;;) {
    const result = await page({ after: cursor, limit: LIMITS.maxMessagePage });
    collected.push(...result.items);
    if (result.next === null) return collected;
    cursor = result.next;
  }
}

// Pages backwards from the newest message, newest first, until one matches `found` or it reaches
// `floor`. Returns what it read above `floor`, ending with the match if there is one.
export async function fetchBackTo(
  page: PageFetcher,
  floor: number,
  found: (message: StoredNotification) => boolean,
): Promise<StoredNotification[]> {
  const collected: StoredNotification[] = [];
  let before: number | undefined;
  for (;;) {
    const result = await page({ before, limit: LIMITS.maxMessagePage });
    for (const message of result.items) {
      if (message.id <= floor) return collected;
      collected.push(message);
      if (found(message)) return collected;
    }
    if (result.next === null) return collected;
    before = result.next;
  }
}
