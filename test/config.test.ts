import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { hasServerUrl, NO_SERVER_URL, serverUrl } from '../src/cli/config.ts';
import { UsageError } from '../src/cli/errors.ts';
import { configDir } from '../src/cli/paths.ts';
import { defaultSettingsFile, normalizeServerUrl, SettingsFile } from '../src/cli/settings.ts';

let dir: string;
let file: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pop-config-'));
  file = join(dir, 'pop', 'config.json');
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('normalizeServerUrl', () => {
  it('keeps the origin and drops trailing slashes', () => {
    assert.equal(normalizeServerUrl('https://pop.example.com/'), 'https://pop.example.com');
    assert.equal(normalizeServerUrl('  http://localhost:8787//  '), 'http://localhost:8787');
  });

  it('keeps a path prefix', () => {
    assert.equal(normalizeServerUrl('https://example.com/pop/'), 'https://example.com/pop');
  });

  it('rejects anything that is not an http or https URL', () => {
    for (const bad of ['', 'pop.example.com', 'ftp://example.com', 'https://u:p@example.com']) {
      assert.throws(() => normalizeServerUrl(bad), UsageError, bad);
    }
    assert.throws(() => normalizeServerUrl('https://example.com/?a=1'), UsageError);
    assert.throws(() => normalizeServerUrl('https://example.com/#x'), UsageError);
  });
});

describe('SettingsFile', () => {
  it('reads nothing when the file does not exist', () => {
    assert.deepEqual(new SettingsFile(file).read(), {});
  });

  it('stores the url and reads it back', () => {
    const settings = new SettingsFile(file);
    settings.setUrl('https://pop.example.com');
    assert.deepEqual(new SettingsFile(file).read(), { url: 'https://pop.example.com' });
    assert.match(readFileSync(file, 'utf8'), /"url": "https:\/\/pop.example.com"/);
  });

  it('replaces an earlier url', () => {
    const settings = new SettingsFile(file);
    settings.setUrl('https://one.example.com');
    settings.setUrl('https://two.example.com');
    assert.equal(settings.read().url, 'https://two.example.com');
  });

  it('refuses a file that is not a JSON object', () => {
    const settings = new SettingsFile(file);
    settings.setUrl('https://pop.example.com');
    writeFileSync(file, '[1]');
    assert.throws(() => settings.read(), /not valid/);
  });

  it('lives next to the keys under XDG_CONFIG_HOME when it is set', () => {
    assert.equal(configDir({ XDG_CONFIG_HOME: '/x' }), '/x/pop');
    assert.equal(defaultSettingsFile({ XDG_CONFIG_HOME: '/x' }), '/x/pop/config.json');
  });
});

describe('serverUrl', () => {
  it('fails when neither POP_URL nor a stored url exists', () => {
    const settings = new SettingsFile(file);
    assert.throws(() => serverUrl({}, settings), new UsageError(NO_SERVER_URL));
    assert.equal(hasServerUrl({}, settings), false);
  });

  it('uses the stored url', () => {
    const settings = new SettingsFile(file);
    settings.setUrl('https://stored.example.com');
    assert.equal(serverUrl({}, settings), 'https://stored.example.com');
    assert.equal(hasServerUrl({}, settings), true);
  });

  it('prefers POP_URL over the stored url and normalizes it', () => {
    const settings = new SettingsFile(file);
    settings.setUrl('https://stored.example.com');
    assert.equal(
      serverUrl({ POP_URL: 'https://env.example.com/' }, settings),
      'https://env.example.com',
    );
  });

  it('treats a blank POP_URL as unset', () => {
    const settings = new SettingsFile(file);
    assert.throws(() => serverUrl({ POP_URL: '   ' }, settings), UsageError);
  });

  it('rejects an invalid POP_URL instead of using it', () => {
    assert.throws(
      () => serverUrl({ POP_URL: 'pop.example.com' }, new SettingsFile(file)),
      UsageError,
    );
  });
});
