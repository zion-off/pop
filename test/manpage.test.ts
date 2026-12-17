import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { LIMITS } from '../src/shared/limits.ts';

const PAGE = 'man/pop.1';
const COMMANDS = ['send', 'ask', 'logs', 'config', 'login', 'logout', 'update'];

const page = readFileSync(PAGE, 'utf8');
const rendered = page.replace(/\\f[BIRP]/g, '').replaceAll('\\-', '-');

function help(...argv: string[]): string {
  return execFileSync(process.execPath, ['src/cli/pop.ts', ...argv, '--help'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
}

const flagsIn = (text: string) => new Set(text.match(/(?<![\w-])--?[a-zA-Z][\w-]*/g));

describe('man page', () => {
  it('documents every command', () => {
    for (const command of COMMANDS) {
      assert.match(page, new RegExp(`^\\.SS ${command}$`, 'm'), command);
    }
  });

  it('mentions every flag that the help texts do', () => {
    const texts = [help(), ...COMMANDS.map((command) => help(command))];
    const missing = [...flagsIn(texts.join('\n'))].filter((flag) => !rendered.includes(flag));
    assert.deepEqual(missing, []);
  });

  it('mentions every environment variable of the help text', () => {
    const variables = help().match(/\bPOP_[A-Z]+\b/g) ?? [];
    assert.ok(variables.length > 0);
    for (const variable of new Set(variables)) assert.match(rendered, new RegExp(variable));
  });

  it('states the limits the CLI enforces', () => {
    assert.match(rendered, new RegExp(`up to ${LIMITS.askOptions} options`));
    assert.match(rendered, new RegExp(`up to ${LIMITS.askOption} characters`));
    assert.match(rendered, new RegExp(`${LIMITS.maxAskSeconds / 3600}h`));
  });

  it('renders without warnings', (t) => {
    const run = spawnSync('groff', ['-man', '-ww', '-z', PAGE], { encoding: 'utf8' });
    if (run.error) return t.skip('groff is not installed');
    assert.equal(run.stderr, '');
    assert.equal(run.status, 0);
  });
});
