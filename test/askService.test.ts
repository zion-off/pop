import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { StoredNotification } from '../src/shared/schemas.ts';
import type { NewNotification } from '../src/worker/repositories/notifications.ts';
import { AskService } from '../src/worker/services/asks.ts';

const ASK: StoredNotification = {
  id: 20,
  channelId: 'c1',
  channelName: 'agent',
  title: 'Deploy',
  message: 'Ship v2?',
  url: null,
  replyTo: null,
  action: { type: 'ask', options: ['Approve', 'Reject'], input: { label: 'Reason' } },
  createdAt: 1,
};

const PLAIN: StoredNotification = { ...ASK, id: 7, action: null };

const ANSWER: StoredNotification = {
  ...ASK,
  id: 21,
  replyTo: ASK.id,
  action: { type: 'answer', options: ['Approve'] },
};

type Options = {
  rows?: StoredNotification[];
  answered?: boolean;
  // The ask is answered, or deleted, between the service reading it and inserting the answer.
  raceTo?: 'answered' | 'deleted';
};

function setup({ rows = [ASK, PLAIN], answered = false, raceTo }: Options = {}) {
  const readable = new Map(rows.map((row) => [row.id, row]));
  const inserted: NewNotification[] = [];
  const broadcast: StoredNotification[] = [];
  const notifications = {
    find: async (id: number) => readable.get(id) ?? null,
    findAnswer: async (askId: number) => (answered && askId === ASK.id ? ANSWER : null),
    insertAnswer: async (answer: NewNotification) => {
      if (raceTo === 'deleted') readable.delete(ASK.id);
      if (raceTo !== undefined) return null;
      inserted.push(answer);
      return 42;
    },
  };
  const settings = { getDefaultRetentionDays: async () => 30 };
  const broadcaster = {
    broadcast: async (_channelId: string, message: StoredNotification) => {
      broadcast.push(message);
      return 1;
    },
  };
  const service = new AskService(notifications as never, settings as never, broadcaster);
  return { service, inserted, broadcast };
}

describe('AskService.answerTo', () => {
  it('returns an ask’s answer, and nothing for other messages', async () => {
    const { service } = setup({ answered: true });
    assert.deepEqual(await service.answerTo(ASK), ANSWER);
    assert.equal(await service.answerTo(PLAIN), null);
  });
});

describe('AskService.answer', () => {
  it('stores and broadcasts the answer, and returns it', async () => {
    const { service, inserted, broadcast } = setup();
    const answer = await service.answer(ASK.id, { options: ['Approve'], text: 'after 5pm' });
    assert.equal(inserted[0]?.message, 'Approve: after 5pm');
    assert.equal(inserted[0]?.replyTo, ASK.id);
    assert.equal(answer.id, 42);
    assert.equal(answer.channelName, 'agent');
    assert.deepEqual(broadcast, [answer]);
  });

  it('rejects an answer to a message that is gone, or is not an ask', async () => {
    const { service } = setup();
    await assert.rejects(service.answer(99, { options: ['Approve'] }), { status: 404 });
    await assert.rejects(service.answer(PLAIN.id, { text: 'hi' }), { status: 400 });
  });

  it('rejects a second answer, even once the first is deleted', async () => {
    const answered: StoredNotification = {
      ...ASK,
      action: { type: 'ask', options: ['Approve', 'Reject'], answeredAt: 2 },
    };
    const { service, inserted } = setup({ rows: [answered] });
    await assert.rejects(service.answer(ASK.id, { options: ['Reject'] }), { status: 409 });
    assert.deepEqual(inserted, []);
  });

  it('rejects an answer once the ask has closed', async () => {
    const closed: StoredNotification = {
      ...ASK,
      action: { type: 'ask', options: ['Approve'], closesAt: Date.now() - 1 },
    };
    const { service } = setup({ rows: [closed] });
    await assert.rejects(service.answer(closed.id, { options: ['Approve'] }), { status: 410 });
  });

  it('rejects an answer that does not fit the ask', async () => {
    const { service, inserted } = setup();
    await assert.rejects(service.answer(ASK.id, { options: ['Maybe'] }), {
      status: 400,
      message: "'Maybe' is not one of the options",
    });
    assert.deepEqual(inserted, []);
  });

  it('reports a conflict when another answer gets in first', async () => {
    const { service, broadcast } = setup({ raceTo: 'answered' });
    await assert.rejects(service.answer(ASK.id, { options: ['Approve'] }), { status: 409 });
    assert.deepEqual(broadcast, []);
  });

  it('reports the ask gone when it is deleted before the answer gets in', async () => {
    const { service, broadcast } = setup({ raceTo: 'deleted' });
    await assert.rejects(service.answer(ASK.id, { options: ['Approve'] }), { status: 404 });
    assert.deepEqual(broadcast, []);
  });
});
