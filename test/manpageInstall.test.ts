import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { installManPage, MAN_PAGE, manDir } from '../src/cli/manpage.ts';
import { tildify } from '../src/cli/paths.ts';

describe('manDir', () => {
  it('uses the share/man/man1 directory beside the executable directory', () => {
    assert.equal(manDir('/home/u/.local/bin/pop', {}), '/home/u/.local/share/man/man1');
  });

  it('prefers POP_MAN_DIR', () => {
    assert.equal(manDir('/home/u/.local/bin/pop', { POP_MAN_DIR: '/opt/man1' }), '/opt/man1');
  });

  it('ignores a blank POP_MAN_DIR', () => {
    assert.equal(manDir('/usr/local/bin/pop', { POP_MAN_DIR: ' ' }), '/usr/local/share/man/man1');
  });
});

describe('installManPage', () => {
  const root = mkdtempSync(join(tmpdir(), 'pop-man-'));
  after(() => rmSync(root, { recursive: true, force: true }));

  it('creates the directory and replaces an older page atomically', () => {
    const dir = join(root, 'share', 'man', 'man1');
    installManPage(dir, Buffer.from('old'));
    const path = installManPage(dir, Buffer.from('new'));
    assert.equal(path, join(dir, MAN_PAGE));
    assert.equal(readFileSync(path, 'utf8'), 'new');
    assert.equal(statSync(dir).isDirectory(), true);
  });

  it('names the file when it cannot write', () => {
    assert.throws(
      () => installManPage(join(root, 'share', 'man', 'man1', MAN_PAGE), Buffer.from('x')),
      /cannot write .*pop\.1/,
    );
  });
});

describe('tildify', () => {
  it('shortens paths under the home directory', () => {
    assert.equal(
      tildify('/home/u/.local/share/man/man1/pop.1', '/home/u'),
      '~/.local/share/man/man1/pop.1',
    );
  });

  it('leaves other paths, including ones that only share a prefix, as they are', () => {
    assert.equal(tildify('/home/u2/pop.1', '/home/u'), '/home/u2/pop.1');
    assert.equal(
      tildify('/usr/local/share/man/man1/pop.1', '/home/u'),
      '/usr/local/share/man/man1/pop.1',
    );
  });
});
