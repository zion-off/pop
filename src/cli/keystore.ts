import { KeystoreError, type KeyBackend } from './keystore-backend.ts';
import { FileBackend } from './keystore-file.ts';
import { BackendUnavailable, MacKeychain, SecretService } from './keystore-os.ts';

export { KeystoreError };

function checkChannel(channel: string): void {
  if (!/^[\w.-]+$/.test(channel)) {
    throw new KeystoreError(`invalid channel name '${channel}' (use letters, digits, . _ -)`);
  }
}

export class Keystore {
  private readonly preferred: KeyBackend;
  private readonly fallback: KeyBackend;
  private readonly warn: (msg: string) => void;

  constructor(
    preferred: KeyBackend,
    fallback: KeyBackend,
    warn: (msg: string) => void = (m) => process.stderr.write(`pop: ${m}\n`),
  ) {
    this.preferred = preferred;
    this.fallback = fallback;
    this.warn = warn;
  }

  set(channel: string, key: string): void {
    checkChannel(channel);
    try {
      this.preferred.set(channel, key);
    } catch (e) {
      if (!(e instanceof BackendUnavailable)) throw e;
      this.fallback.set(channel, key);
      this.warn(
        `${this.preferred.name} unavailable (${e.message}); stored the key in ${this.describe(this.fallback)}`,
      );
    }
  }

  get(channel: string): string | null {
    checkChannel(channel);
    return this.preferred.get(channel) ?? this.fallback.get(channel);
  }

  delete(channel: string): boolean {
    checkChannel(channel);
    const fromPreferred = this.preferred.delete(channel);
    const fromFallback = this.fallback.delete(channel);
    return fromPreferred || fromFallback;
  }

  private describe(backend: KeyBackend): string {
    return backend instanceof FileBackend ? backend.path : backend.name;
  }
}

const preferred = process.platform === 'darwin' ? new MacKeychain() : new SecretService();
const keystore = new Keystore(preferred, new FileBackend());

export const setKey = (channel: string, key: string): void => keystore.set(channel, key);
export const getKey = (channel: string): string | null => keystore.get(channel);
export const deleteKey = (channel: string): boolean => keystore.delete(channel);
