import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseSendArgs } from '../src/cli/args.ts';

describe('parseSendArgs', () => {
  it('collects title, flags and message words', () => {
    const a = parseSendArgs(['-t', 'Deploy', '-q', 'all', 'done']);
    assert.equal(a.title, 'Deploy');
    assert.equal(a.quiet, true);
    assert.deepEqual(a.message, ['all', 'done']);
  });

  it('keeps a lone dash as a message word', () => {
    assert.deepEqual(parseSendArgs(['-']).message, ['-']);
  });

  it('rejects unknown options', () => {
    assert.throws(() => parseSendArgs(['--nope']));
  });
});
