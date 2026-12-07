import { spawnSync } from 'node:child_process';
import { KeystoreError, type KeyBackend } from './keystore-backend.ts';

const SERVICE = 'pop';

export class BackendUnavailable extends KeystoreError {}

interface Result {
  status: number | null;
  stdout: string;
  stderr: string;
  missing: boolean;
}

function run(cmd: string, args: string[], input?: string): Result {
  const r = spawnSync(cmd, args, { input, encoding: 'utf8' });
  const missing = (r.error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT';
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '', missing };
}

export class MacKeychain implements KeyBackend {
  readonly name = 'macOS keychain';

  // `security -i` reads commands from stdin, which keeps the key out of the process list.
  set(channel: string, key: string): void {
    if (!/^[\w.~-]+$/.test(key)) throw new KeystoreError('key contains unexpected characters');
    const cmd = `add-generic-password -U -s ${SERVICE} -a ${channel} -w ${key}\n`;
    const r = run('security', ['-i'], cmd);
    if (r.missing) throw new BackendUnavailable('the macOS `security` tool was not found');
    if (r.status !== 0) throw new KeystoreError(`keychain write failed: ${r.stderr.trim()}`);
  }

  get(channel: string): string | null {
    const r = run('security', ['find-generic-password', '-s', SERVICE, '-a', channel, '-w']);
    if (r.missing) return null;
    return r.status === 0 ? r.stdout.trim() || null : null;
  }

  delete(channel: string): boolean {
    const r = run('security', ['delete-generic-password', '-s', SERVICE, '-a', channel]);
    if (r.missing) return false;
    return r.status === 0;
  }
}

const attrs = (channel: string) => ['service', SERVICE, 'account', channel];

export class SecretService implements KeyBackend {
  readonly name = 'Secret Service';

  set(channel: string, key: string): void {
    const r = run(
      'secret-tool',
      ['store', `--label=pop API key (${channel})`, ...attrs(channel)],
      key,
    );
    if (r.missing) throw new BackendUnavailable('`secret-tool` (libsecret-tools) is not installed');
    if (r.status !== 0)
      throw new BackendUnavailable(r.stderr.trim() || 'secret service write failed');
  }

  get(channel: string): string | null {
    const r = run('secret-tool', ['lookup', ...attrs(channel)]);
    if (r.missing) return null;
    return r.status === 0 ? r.stdout.trim() || null : null;
  }

  delete(channel: string): boolean {
    const r = run('secret-tool', ['clear', ...attrs(channel)]);
    if (r.missing) return false;
    return r.status === 0;
  }
}
