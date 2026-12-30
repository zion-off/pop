import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { launchPath } from '../src/shared/launch.ts';
import { encodePushMessage, readPushMessage } from '../src/shared/pushMessage.ts';

const ORIGIN = 'https://pop.example';

describe('launchPath', () => {
  it('opens the app at a notification, or at its start without one', () => {
    assert.equal(launchPath(42), '/?notification=42');
    assert.equal(launchPath(undefined), '/');
  });
});

describe('readPushMessage', () => {
  it('reads back what the server encodes', () => {
    const message = encodePushMessage(
      {
        title: 'Build',
        message: 'Done',
        channel: 'ci',
        notificationId: 7,
        channelId: 'c1',
        url: 'https://ci.example/runs/7',
      },
      ORIGIN,
    );

    assert.deepEqual(readPushMessage(JSON.parse(JSON.stringify(message))), {
      title: 'Build',
      body: 'Done',
      data: { notificationId: 7, channelId: 'c1', url: 'https://ci.example/runs/7' },
    });
  });

  it('reads a message without data', () => {
    const message = { web_push: 8030, notification: { title: 'pop', body: 'Test', navigate: '/' } };
    assert.deepEqual(readPushMessage(message), { title: 'pop', body: 'Test', data: {} });
  });

  it('rejects anything that is not a declarative push with a title and body', () => {
    const notification = { title: 'Build', body: 'Done', navigate: `${ORIGIN}/` };
    assert.equal(readPushMessage({ title: 'Build', message: 'Done', channel: 'ci' }), null);
    assert.equal(readPushMessage({ web_push: 1, notification }), null);
    assert.equal(
      readPushMessage({ web_push: 8030, notification: { ...notification, title: '' } }),
      null,
    );
    assert.equal(readPushMessage({ web_push: 8030, notification: { title: 'Build' } }), null);
    assert.equal(readPushMessage({ web_push: 8030 }), null);
    assert.equal(readPushMessage(null), null);
  });

  it('rejects data a tap could not use safely', () => {
    const message = (data: unknown) => ({
      web_push: 8030,
      notification: { title: 'Build', body: 'Done', navigate: `${ORIGIN}/`, data },
    });
    assert.equal(readPushMessage(message({ notificationId: -1 })), null);
    assert.equal(readPushMessage(message({ url: 'javascript:alert(1)' })), null);
    assert.equal(readPushMessage(message('not an object')), null);
  });
});
