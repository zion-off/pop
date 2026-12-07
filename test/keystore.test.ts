import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { KeystoreError, type KeyBackend } from '../src/cli/keystore-backend.ts';
import { FileBackend } from '../src/cli/keystore-file.ts';
import { BackendUnavailable } from '../src/cli/keystore-os.ts';
import { Keystore } from '../src/cli/keystore.ts';

class FakeBackend implements KeyBackend {
  readonly name = 'fake';
  keys = new Map<string, string>();
  private readonly down: boolean;
  constructor(down = false) {
    this.down = down;
  }
  set(channel: string, key: string): void {
    if (this.down) throw new BackendUnavailable('no bus');
    this.keys.set(channel, key);
  }
  get(channel: string): string | null {
    return this.keys.get(channel) ?? null;
  }
  delete(channel: string): boolean {
    return this.keys.delete(channel);
  }
}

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

describe('Keystore', () => {
  it('falls back to the second backend and warns when the first is unavailable', () => {
    const fallback = new FakeBackend();
    const warnings: string[] = [];
    const store = new Keystore(new FakeBackend(true), fallback, (m) => warnings.push(m));
    store.set('deploys', 'k1');
    assert.equal(store.get('deploys'), 'k1');
    assert.equal(warnings.length, 1);
    assert.ok(!warnings[0]!.includes('k1'));
  });

  it('does not fall back on other errors', () => {
    const broken: KeyBackend = {
      name: 'broken',
      set: () => {
        throw new KeystoreError('bad key');
      },
      get: () => null,
      delete: () => false,
    };
    assert.throws(() => new Keystore(broken, new FakeBackend()).set('a', 'b'), /bad key/);
  });

  it('deletes from both backends', () => {
    const a = new FakeBackend();
    const b = new FakeBackend();
    a.keys.set('c', '1');
    b.keys.set('c', '2');
    assert.equal(new Keystore(a, b).delete('c'), true);
    assert.equal(a.get('c') ?? b.get('c'), null);
  });

  it('rejects invalid channel names', () => {
    assert.throws(
      () => new Keystore(new FakeBackend(), new FakeBackend()).get('a b'),
      KeystoreError,
    );
  });
});
