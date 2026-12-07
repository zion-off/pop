import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { KeystoreError } from '../src/cli/keystore-backend.ts';
import { FileBackend } from '../src/cli/keystore-file.ts';

describe('FileBackend', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'pop-keys-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('stores keys privately and reads them back', () => {
    const file = new FileBackend(join(dir, 'nested', 'keys.json'));
    file.set('deploys', 'k1');
    file.set('ci', 'k2');
    assert.equal(file.get('deploys'), 'k1');
    assert.equal(statSync(file.path).mode & 0o777, 0o600);
    assert.equal(statSync(join(dir, 'nested')).mode & 0o777, 0o700);
  });

  it('reports whether delete removed anything', () => {
    const file = new FileBackend(join(dir, 'keys.json'));
    file.set('deploys', 'k1');
    assert.equal(file.delete('deploys'), true);
    assert.equal(file.delete('deploys'), false);
    assert.equal(file.get('deploys'), null);
  });

  it('refuses to overwrite a corrupt file', () => {
    const path = join(dir, 'keys.json');
    writeFileSync(path, 'not json');
    assert.throws(() => new FileBackend(path).set('a', 'b'), KeystoreError);
  });
});
