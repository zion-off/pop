import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { configure } from '../src/cli/configure.ts';
import { UsageError } from '../src/cli/errors.ts';
import { SettingsFile } from '../src/cli/settings.ts';

let dir: string;
let settings: SettingsFile;
let stdout: string[];
let stderr: string[];
const realStdout = process.stdout.write.bind(process.stdout);
const realStderr = process.stderr.write.bind(process.stderr);
const realUrl = process.env.POP_URL;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pop-configure-'));
  settings = new SettingsFile(join(dir, 'pop', 'config.json'));
  stdout = [];
  stderr = [];
  delete process.env.POP_URL;
  process.stdout.write = ((text: string) => {
    stdout.push(text);
    return true;
  }) as typeof process.stdout.write;
  process.stderr.write = ((text: string) => {
    stderr.push(text);
    return true;
  }) as typeof process.stderr.write;
});

afterEach(() => {
  process.stdout.write = realStdout;
  process.stderr.write = realStderr;
  if (realUrl === undefined) delete process.env.POP_URL;
  else process.env.POP_URL = realUrl;
  rmSync(dir, { recursive: true, force: true });
});

describe('configure', () => {
  it('shows that no url is set', () => {
    configure([], settings);
    assert.deepEqual(stdout, ['url: (not set)\n']);
  });

  it('stores a normalized url and says where', () => {
    configure(['url', 'https://pop.example.com/'], settings);
    assert.equal(settings.read().url, 'https://pop.example.com');
    assert.match(stderr.join(''), /saved server URL https:\/\/pop.example.com to .*config.json/);
  });

  it('prints only the stored url for `url`', () => {
    settings.setUrl('https://pop.example.com');
    configure(['url'], settings);
    assert.deepEqual(stdout, ['https://pop.example.com\n']);
  });

  it('fails for `url` when nothing is stored', () => {
    assert.throws(() => configure(['url'], settings), UsageError);
  });

  it('answers help anywhere in the arguments without changing anything', () => {
    configure(['url', '--help'], settings);
    assert.match(stdout.join(''), /Usage: pop config/);
    assert.equal(settings.read().url, undefined);
  });

  it('warns when POP_URL overrides the stored url', () => {
    process.env.POP_URL = 'https://env.example.com';
    settings.setUrl('https://stored.example.com');
    configure([], settings);
    assert.match(stderr.join(''), /POP_URL is set and overrides/);
  });

  it('rejects an unknown setting and extra arguments', () => {
    assert.throws(() => configure(['colour', 'red'], settings), UsageError);
    assert.throws(() => configure(['url', 'https://a.example.com', 'extra'], settings), UsageError);
  });
});
