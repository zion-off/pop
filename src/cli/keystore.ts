import { spawnSync } from 'node:child_process';

const SERVICE = 'pop';

export class KeystoreError extends Error {}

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

function checkChannel(channel: string): void {
  if (!/^[\w.-]+$/.test(channel)) {
    throw new KeystoreError(`invalid channel name '${channel}' (use letters, digits, . _ -)`);
  }
}

function unavailable(): never {
  const hint =
    process.platform === 'darwin'
      ? 'the macOS `security` tool was not found'
      : 'install `secret-tool` (libsecret-tools) and run a Secret Service provider such as GNOME Keyring';
  throw new KeystoreError(`no keystore available: ${hint}. Set POP_KEY instead.`);
}

// `security -i` reads commands from stdin, which keeps the key out of the process list.
function macSet(channel: string, key: string): void {
  if (!/^[\w.~-]+$/.test(key)) throw new KeystoreError('key contains unexpected characters');
  const cmd = `add-generic-password -U -s ${SERVICE} -a ${channel} -w ${key}\n`;
  const r = run('security', ['-i'], cmd);
  if (r.missing) unavailable();
  if (r.status !== 0) throw new KeystoreError(`keychain write failed: ${r.stderr.trim()}`);
}

function macGet(channel: string): string | null {
  const r = run('security', ['find-generic-password', '-s', SERVICE, '-a', channel, '-w']);
  if (r.missing) return null;
  return r.status === 0 ? r.stdout.trim() || null : null;
}

function macDelete(channel: string): boolean {
  const r = run('security', ['delete-generic-password', '-s', SERVICE, '-a', channel]);
  if (r.missing) unavailable();
  return r.status === 0;
}

const attrs = (channel: string) => ['service', SERVICE, 'account', channel];

function linuxSet(channel: string, key: string): void {
  const r = run(
    'secret-tool',
    ['store', `--label=pop API key (${channel})`, ...attrs(channel)],
    key,
  );
  if (r.missing) unavailable();
  if (r.status !== 0) throw new KeystoreError(`secret service write failed: ${r.stderr.trim()}`);
}

function linuxGet(channel: string): string | null {
  const r = run('secret-tool', ['lookup', ...attrs(channel)]);
  if (r.missing) return null;
  return r.status === 0 ? r.stdout.trim() || null : null;
}

function linuxDelete(channel: string): boolean {
  const r = run('secret-tool', ['clear', ...attrs(channel)]);
  if (r.missing) unavailable();
  return r.status === 0;
}

const mac = process.platform === 'darwin';

export function setKey(channel: string, key: string): void {
  checkChannel(channel);
  mac ? macSet(channel, key) : linuxSet(channel, key);
}

export function getKey(channel: string): string | null {
  checkChannel(channel);
  return mac ? macGet(channel) : linuxGet(channel);
}

export function deleteKey(channel: string): boolean {
  checkChannel(channel);
  return mac ? macDelete(channel) : linuxDelete(channel);
}
