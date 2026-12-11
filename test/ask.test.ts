import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  type Ask,
  answerFields,
  answerProblem,
  askAction,
  isAnswered,
  isClosed,
  replyTitle,
  requiresText,
  tapLink,
} from '../src/shared/ask.ts';
import { LIMITS } from '../src/shared/limits.ts';
import type { AskAction } from '../src/shared/schemas.ts';

const BOTH: AskAction = { type: 'ask', options: ['Approve', 'Reject'], input: { label: 'Reason' } };
const OPTIONS: AskAction = { type: 'ask', options: ['Approve'] };
const FIELD: AskAction = { type: 'ask', input: { label: 'Reason' } };

const ASK: Ask = {
  id: 20,
  channelId: 'c1',
  channelName: 'agent',
  title: 'Deploy',
  message: 'Ship v2?',
  url: 'https://ci.example/runs/9',
  replyTo: null,
  action: BOTH,
  createdAt: 1,
};

describe('askAction', () => {
  it('closes closesIn seconds after now', () => {
    assert.deepEqual(askAction({ options: ['Yes'], closesIn: 60 }, 1000), {
      type: 'ask',
      options: ['Yes'],
      closesAt: 61_000,
    });
  });

  it('never closes without closesIn', () => {
    assert.deepEqual(askAction({ input: { label: 'Name' } }, 1000), {
      type: 'ask',
      input: { label: 'Name' },
    });
  });
});

describe('isClosed and requiresText', () => {
  it('closes at closesAt, and never without it', () => {
    assert.equal(isClosed({ ...OPTIONS, closesAt: 10 }, 9), false);
    assert.equal(isClosed({ ...OPTIONS, closesAt: 10 }, 10), true);
    assert.equal(isClosed(OPTIONS, Number.MAX_SAFE_INTEGER), false);
  });

  it('counts an ask answered once it is marked', () => {
    assert.equal(isAnswered(OPTIONS), false);
    assert.equal(isAnswered({ ...OPTIONS, answeredAt: 5 }), true);
  });

  it('requires text only when the field is the whole card', () => {
    assert.equal(requiresText(FIELD), true);
    assert.equal(requiresText(BOTH), false);
  });
});

describe('answerProblem', () => {
  it('accepts an option with or without text when there are options', () => {
    assert.equal(answerProblem(BOTH, { options: ['Approve'] }), null);
    assert.equal(answerProblem(BOTH, { options: ['Approve'], text: 'after 5pm' }), null);
  });

  it('needs one of the options when there are options', () => {
    assert.equal(answerProblem(BOTH, { text: 'later' }), 'Pick one of the options');
    assert.equal(answerProblem(BOTH, { options: ['Maybe'] }), "'Maybe' is not one of the options");
  });

  it('needs text, and no option, when the field is the whole card', () => {
    assert.equal(answerProblem(FIELD, { text: 'because' }), null);
    assert.equal(answerProblem(FIELD, { options: ['Approve'] }), 'This ask has no options');
  });

  it('allows several options only when the ask does', () => {
    const multiple: AskAction = { ...BOTH, multiple: true };
    assert.equal(answerProblem(multiple, { options: ['Approve', 'Reject'] }), null);
    assert.equal(
      answerProblem(BOTH, { options: ['Approve', 'Reject'] }),
      'Pick only one of the options',
    );
    assert.equal(
      answerProblem(multiple, { options: ['Approve', 'Maybe'] }),
      "'Maybe' is not one of the options",
    );
  });

  it('refuses text when there is no field', () => {
    assert.equal(
      answerProblem(OPTIONS, { options: ['Approve'], text: 'x' }),
      'This ask has no field to fill in',
    );
  });
});

describe('answerFields', () => {
  it('replies to the ask with the option and text as its message', () => {
    assert.deepEqual(answerFields(ASK, { options: ['Approve'], text: 'after 5pm' }, 5), {
      channelId: 'c1',
      title: 'Reply to: Deploy',
      message: 'Approve: after 5pm',
      url: null,
      replyTo: 20,
      action: { type: 'answer', options: ['Approve'], text: 'after 5pm' },
      createdAt: 5,
    });
  });

  it('lists several options before the text', () => {
    assert.equal(
      answerFields(ASK, { options: ['Approve', 'Reject'], text: 'both' }, 5).message,
      'Approve, Reject: both',
    );
  });

  it('puts picked options in the ask’s order, whatever order they were picked in', () => {
    const multiple: Ask = { ...ASK, action: { ...BOTH, multiple: true } };
    const fields = answerFields(multiple, { options: ['Reject', 'Approve'] }, 5);
    assert.equal(fields.message, 'Approve, Reject');
    assert.deepEqual(fields.action, { type: 'answer', options: ['Approve', 'Reject'] });
  });

  it('uses just the option or just the text when that is all there is', () => {
    assert.equal(answerFields(ASK, { options: ['Approve'] }, 5).message, 'Approve');
    assert.equal(answerFields(ASK, { text: 'after 5pm' }, 5).message, 'after 5pm');
  });
});

describe('tapLink', () => {
  it('opens a message’s link, but never an ask’s', () => {
    assert.equal(tapLink({ ...ASK, action: null }), ASK.url);
    assert.equal(tapLink(ASK), null);
  });
});

describe('replyTitle', () => {
  it('titles a reply after what it replies to, within the title limit', () => {
    assert.equal(replyTitle('Deploy'), 'Reply to: Deploy');
    assert.equal(Array.from(replyTitle('🚀'.repeat(LIMITS.title))).length, LIMITS.title);
  });
});
