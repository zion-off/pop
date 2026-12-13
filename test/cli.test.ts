import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseSendArgs } from '../src/cli/args.ts';

describe('parseSendArgs', () => {
  it('parses --no-push and defaults it to false', () => {
    assert.equal(parseSendArgs(['--no-push', 'hi']).noPush, true);
    assert.equal(parseSendArgs(['hi']).noPush, false);
  });

  it('collects title, flags and message words', () => {
    const a = parseSendArgs(['-t', 'Deploy', '-q', 'all', 'done']);
    assert.equal(a.title, 'Deploy');
    assert.equal(a.quiet, true);
    assert.deepEqual(a.message, ['all', 'done']);
  });

  it('takes a link with -u or --url', () => {
    assert.equal(parseSendArgs(['-u', 'https://a.example', 'hi']).url, 'https://a.example');
    assert.equal(parseSendArgs(['--url', 'https://b.example', 'hi']).url, 'https://b.example');
    assert.equal(parseSendArgs(['hi']).url, undefined);
  });

  it('keeps a lone dash as a message word', () => {
    assert.deepEqual(parseSendArgs(['-']).message, ['-']);
  });

  it('rejects unknown options', () => {
    assert.throws(() => parseSendArgs(['--nope']));
  });
});
