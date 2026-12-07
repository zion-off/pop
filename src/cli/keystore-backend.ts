export class KeystoreError extends Error {}

export interface KeyBackend {
  readonly name: string;
  set(channel: string, key: string): void;
  get(channel: string): string | null;
  delete(channel: string): boolean;
}
