import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const MAN_PAGE = 'pop.1';

export function manDir(binary: string, env: NodeJS.ProcessEnv = process.env): string {
  return env.POP_MAN_DIR?.trim() || join(dirname(dirname(binary)), 'share', 'man', 'man1');
}

const cannotWrite = (path: string, e: unknown) =>
  new Error(`cannot write ${path}: ${(e as Error).message}`);

export function installManPage(dir: string, page: Buffer): string {
  const path = join(dir, MAN_PAGE);
  try {
    mkdirSync(dir, { recursive: true });
  } catch (e) {
    throw cannotWrite(path, e);
  }
  const tmp = `${path}.${process.pid}.tmp`;
  try {
    writeFileSync(tmp, page);
    renameSync(tmp, path);
  } catch (e) {
    rmSync(tmp, { force: true });
    throw cannotWrite(path, e);
  }
  return path;
}
