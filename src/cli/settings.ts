import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { UsageError } from './errors.ts';
import { configDir } from './paths.ts';

export type Settings = { url?: string };

export function defaultSettingsFile(env: NodeJS.ProcessEnv = process.env): string {
  return join(configDir(env), 'config.json');
}

export function normalizeServerUrl(input: string): string {
  let parsed: URL;
  try {
    parsed = new URL(input.trim());
  } catch {
    throw new UsageError(`invalid server URL '${input}' (include http:// or https://)`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new UsageError(`invalid server URL '${input}' (use http:// or https://)`);
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new UsageError(`invalid server URL '${input}' (no credentials, query or fragment)`);
  }
  return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
}

export class SettingsFile {
  readonly path: string;

  constructor(path: string = defaultSettingsFile()) {
    this.path = path;
  }

  read(): Settings {
    let raw: string;
    try {
      raw = readFileSync(this.path, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return {};
      throw new Error(`cannot read ${this.path}: ${(e as Error).message}`);
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error();
      const { url } = parsed as { url?: unknown };
      return typeof url === 'string' ? { url } : {};
    } catch {
      throw new Error(`${this.path} is not valid; fix or delete it`);
    }
  }

  setUrl(url: string): void {
    this.write({ ...this.read(), url });
  }

  private write(settings: Settings): void {
    mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 });
    const tmp = `${this.path}.${process.pid}.tmp`;
    try {
      writeFileSync(tmp, `${JSON.stringify(settings, null, 2)}\n`);
      renameSync(tmp, this.path);
    } catch (e) {
      rmSync(tmp, { force: true });
      throw new Error(`cannot write ${this.path}: ${(e as Error).message}`);
    }
  }
}
