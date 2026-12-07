import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { KeystoreError, type KeyBackend } from './keystore-backend.ts';

export function defaultKeyFile(env: NodeJS.ProcessEnv = process.env): string {
  const base = env.XDG_CONFIG_HOME?.trim() || join(homedir(), '.config');
  return join(base, 'pop', 'keys.json');
}

export class FileBackend implements KeyBackend {
  readonly name = 'file';

  readonly path: string;

  constructor(path: string = defaultKeyFile()) {
    this.path = path;
  }

  set(channel: string, key: string): void {
    const keys = this.read();
    keys.set(channel, key);
    this.write(keys);
  }

  get(channel: string): string | null {
    return this.read().get(channel) ?? null;
  }

  delete(channel: string): boolean {
    const keys = this.read();
    if (!keys.delete(channel)) return false;
    this.write(keys);
    return true;
  }

  private read(): Map<string, string> {
    let raw: string;
    try {
      raw = readFileSync(this.path, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return new Map();
      throw new KeystoreError(`cannot read ${this.path}: ${(e as Error).message}`);
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error();
      return new Map(
        Object.entries(parsed).filter((e): e is [string, string] => typeof e[1] === 'string'),
      );
    } catch {
      throw new KeystoreError(`${this.path} is not valid; fix or delete it`);
    }
  }

  private write(keys: Map<string, string>): void {
    const dir = dirname(this.path);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const tmp = `${this.path}.${process.pid}.tmp`;
    try {
      writeFileSync(tmp, `${JSON.stringify(Object.fromEntries(keys), null, 2)}\n`, { mode: 0o600 });
      chmodSync(tmp, 0o600);
      renameSync(tmp, this.path);
    } catch (e) {
      throw new KeystoreError(`cannot write ${this.path}: ${(e as Error).message}`);
    }
  }
}
