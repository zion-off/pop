import assert from 'node:assert/strict';
import { beforeEach, describe, it, mock } from 'node:test';
import { MS_PER_DAY } from '../src/shared/limits.ts';
import type { Action } from '../src/shared/schemas.ts';
import { ApiKeyRepository } from '../src/worker/repositories/apiKeys.ts';
import { ChannelRepository } from '../src/worker/repositories/channels.ts';
import {
  NotificationRepository,
  type NewNotification,
} from '../src/worker/repositories/notifications.ts';
import { SettingsRepository } from '../src/worker/repositories/settings.ts';
import { sqliteD1 } from './support/sqlite-d1.ts';

const NOW = 1_000_000;
const RETENTION_DAYS = 30;
const ASK: Action = { type: 'ask', options: ['Yes', 'No'], closesAt: NOW + 60_000 };
const ANSWER: Action = { type: 'answer', options: ['Yes'] };

function message(overrides: Partial<NewNotification> = {}): NewNotification {
  return {
    channelId: 'c1',
    title: 'Deploy',
    message: 'Ship it?',
    url: null,
    replyTo: null,
    action: null,
    createdAt: NOW,
    ...overrides,
  };
}

async function freshDatabase(): Promise<D1Database> {
  const { ensureSchema } = (await import(
    `../src/worker/db/migrations.ts?fresh=${Math.random()}`
  )) as typeof import('../src/worker/db/migrations.ts');
  const db = sqliteD1();
  await ensureSchema(db);
  for (const id of ['c1', 'c2']) {
    await db
      .prepare('INSERT INTO channels (id, name, created_at) VALUES (?, ?, ?)')
      .bind(id, id, NOW)
      .run();
  }
  return db;
}

describe('NotificationRepository on SQLite', () => {
  let repository: NotificationRepository;

  beforeEach(async () => {
    mock.method(console, 'log', () => {});
    repository = new NotificationRepository(await freshDatabase());
  });

  const find = (id: number) => repository.find(id, NOW, RETENTION_DAYS);

  it('stores and reads back an ask and its answer', async () => {
    const askId = await repository.insert(message({ action: ASK }));
    assert.ok(askId !== null);
    const answerId = await repository.insertAnswer(
      message({ title: 'Reply to: Deploy', message: 'Yes', replyTo: askId, action: ANSWER }),
    );
    assert.ok(answerId !== null);

    assert.deepEqual((await find(askId))?.action, { ...ASK, answeredAt: NOW });
    const answer = await repository.findAnswer(askId, NOW, RETENTION_DAYS);
    assert.equal(answer?.id, answerId);
    assert.equal(answer?.replyTo, askId);
    assert.deepEqual(answer?.action, ANSWER);
  });

  it('reads a plain message with no reply or action as nulls', async () => {
    const id = await repository.insert(message());
    const stored = await find(id ?? 0);
    assert.equal(stored?.replyTo, null);
    assert.equal(stored?.action, null);
  });

  it('refuses a second answer to the same ask', async () => {
    const askId = await repository.insert(message({ action: ASK }));
    const answer = message({ replyTo: askId, action: ANSWER });
    assert.ok((await repository.insertAnswer(answer)) !== null);
    assert.equal(await repository.insertAnswer(answer), null);
  });

  it('refuses an answer to an ask that is gone or in another channel', async () => {
    const askId = await repository.insert(message({ action: ASK }));
    const answer = message({ replyTo: askId, action: ANSWER });
    assert.equal(await repository.insertAnswer({ ...answer, channelId: 'c2' }), null);
    assert.equal(await repository.insertAnswer({ ...answer, replyTo: 999 }), null);
  });

  it('marks the ask answered along with storing the answer', async () => {
    const askId = await repository.insert(message({ action: ASK }));
    await repository.insertAnswer(message({ replyTo: askId, action: ANSWER, createdAt: NOW + 5 }));
    assert.deepEqual((await find(askId ?? 0))?.action, { ...ASK, answeredAt: NOW + 5 });
  });

  it('refuses a new answer once the first is deleted, since the ask stays answered', async () => {
    const askId = await repository.insert(message({ action: ASK }));
    const answer = message({ replyTo: askId, action: ANSWER });
    const answerId = await repository.insertAnswer(answer);
    await repository.delete(answerId ?? 0);
    assert.equal(await repository.insertAnswer(answer), null);
  });

  it('refuses an answer to a message that is not an ask, and leaves it as it was', async () => {
    const id = await repository.insert(message());
    assert.equal(await repository.insertAnswer(message({ replyTo: id, action: ANSWER })), null);
    assert.equal((await find(id ?? 0))?.action, null);
  });

  it('allows any number of plain replies', async () => {
    const id = await repository.insert(message());
    assert.ok((await repository.insert(message({ replyTo: id }))) !== null);
    assert.ok((await repository.insert(message({ replyTo: id }))) !== null);
  });

  it('stores a reply to a message that is gone or in another channel as no reply', async () => {
    const id = await repository.insert(message());
    const elsewhere = await repository.insert(message({ channelId: 'c2', replyTo: id }));
    const orphan = await repository.insert(message({ replyTo: 999 }));
    assert.equal((await find(elsewhere ?? 0))?.replyTo, null);
    assert.equal((await find(orphan ?? 0))?.replyTo, null);
  });

  it('refuses a message to a channel that is gone', async () => {
    assert.equal(await repository.insert(message({ channelId: 'gone' })), null);
  });

  it('keeps an answer when its ask is deleted, with no reply_to', async () => {
    const askId = await repository.insert(message({ action: ASK }));
    const answerId = await repository.insertAnswer(message({ replyTo: askId, action: ANSWER }));
    assert.equal(await repository.delete(askId ?? 0), true);
    assert.equal((await find(answerId ?? 0))?.replyTo, null);
  });

  it('finds no answer for an ask nobody answered', async () => {
    const askId = await repository.insert(message({ action: ASK }));
    await repository.insert(message({ replyTo: askId }));
    assert.equal(await repository.findAnswer(askId ?? 0, NOW, RETENTION_DAYS), null);
  });

  it('pages with optional channel, before, and after filters and excludes expired rows', async () => {
    const expiredAt = NOW - (RETENTION_DAYS + 1) * MS_PER_DAY;
    await repository.insert(message({ channelId: 'c1', message: 'old', createdAt: expiredAt }));
    const id1 = await repository.insert(message({ channelId: 'c1', message: 'one' }));
    const id2 = await repository.insert(message({ channelId: 'c2', message: 'two' }));
    const id3 = await repository.insert(message({ channelId: 'c1', message: 'three' }));
    const id4 = await repository.insert(message({ channelId: 'c1', message: 'four' }));

    const all = await repository.page({
      channelId: null,
      before: null,
      after: null,
      limit: 10,
      now: NOW,
      defaultRetentionDays: RETENTION_DAYS,
    });
    assert.deepEqual(
      all.map((row) => row.id),
      [id4, id3, id2, id1],
    );

    const channelBefore = await repository.page({
      channelId: 'c1',
      before: id4,
      after: null,
      limit: 1,
      now: NOW,
      defaultRetentionDays: RETENTION_DAYS,
    });
    assert.deepEqual(
      channelBefore.map((row) => row.id),
      [id3, id1],
    );

    const channelAfter = await repository.page({
      channelId: 'c1',
      before: null,
      after: id1,
      limit: 10,
      now: NOW,
      defaultRetentionDays: RETENTION_DAYS,
    });
    assert.deepEqual(
      channelAfter.map((row) => row.id),
      [id3, id4],
    );
  });
});

describe('ApiKeyRepository.listByChannel on SQLite', () => {
  it('returns only keys belonging to the requested channel', async () => {
    mock.method(console, 'log', () => {});
    const keys = new ApiKeyRepository(await freshDatabase());
    await keys.insert({ id: 'k1', channelId: 'c1', keyHash: 'h1', hint: '1111', createdAt: 1 });
    await keys.insert({ id: 'k2', channelId: 'c2', keyHash: 'h2', hint: '2222', createdAt: 2 });
    await keys.insert({ id: 'k3', channelId: 'c1', keyHash: 'h3', hint: '3333', createdAt: 3 });

    assert.deepEqual(
      (await keys.listByChannel('c1')).map((k) => k.id),
      ['k1', 'k3'],
    );
  });
});

describe('SettingsRepository cache', () => {
  it('memoizes defaultRetentionDays per instance and updates on write', async () => {
    mock.method(console, 'log', () => {});
    const base = await freshDatabase();
    let reads = 0;
    const db = {
      prepare(sql: string) {
        if (sql.startsWith('SELECT value FROM settings')) reads += 1;
        return base.prepare(sql);
      },
    } as unknown as D1Database;

    const settings = new SettingsRepository(db);
    assert.deepEqual(
      await Promise.all([settings.getDefaultRetentionDays(), settings.getDefaultRetentionDays()]),
      [30, 30],
    );
    assert.equal(reads, 1);

    await settings.setDefaultRetentionDays(14);
    assert.equal(await settings.getDefaultRetentionDays(), 14);
    assert.equal(reads, 1);
  });

  it('clears the cached promise after a read failure so the next call retries', async () => {
    let attempts = 0;
    const db = {
      prepare() {
        return {
          bind() {
            return this;
          },
          async first() {
            attempts += 1;
            if (attempts === 1) throw new Error('d1 timeout');
            return { value: '7' };
          },
        };
      },
    } as unknown as D1Database;

    const settings = new SettingsRepository(db);
    await assert.rejects(settings.getDefaultRetentionDays(), /d1 timeout/);
    assert.equal(await settings.getDefaultRetentionDays(), 7);
    assert.equal(attempts, 2);
  });
});

describe('ChannelRepository on SQLite', () => {
  it('counts only non-expired notifications in list and find, and returns null when missing', async () => {
    const db = await freshDatabase();
    const channels = new ChannelRepository(db);
    const notifications = new NotificationRepository(db);
    const now = 40 * MS_PER_DAY;
    const context = { now, defaultRetentionDays: 30 };

    await notifications.insert(message({ channelId: 'c1', createdAt: now - 5 * MS_PER_DAY }));
    await notifications.insert(message({ channelId: 'c1', createdAt: now - 35 * MS_PER_DAY }));

    const listed = await channels.list(context);
    assert.deepEqual(
      listed.map((row) => ({ id: row.id, count: row.notificationCount })),
      [
        { id: 'c1', count: 1 },
        { id: 'c2', count: 0 },
      ],
    );

    const found = await channels.find('c1', context);
    assert.equal(found?.notificationCount, 1);

    const empty = await channels.find('c2', context);
    assert.equal(empty?.notificationCount, 0);

    assert.equal(await channels.find('missing', context), null);
  });
});
