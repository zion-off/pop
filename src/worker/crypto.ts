import { isoBase64URL } from '@simplewebauthn/server/helpers';

const encoder = new TextEncoder();

export function randomToken(byteLength: number): string {
  return isoBase64URL.fromBuffer(crypto.getRandomValues(new Uint8Array(byteLength)));
}

async function sha256(value: string): Promise<ArrayBuffer> {
  return crypto.subtle.digest('SHA-256', encoder.encode(value));
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = new Uint8Array(await sha256(value));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function constantTimeEquals(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([sha256(a), sha256(b)]);
  return crypto.subtle.timingSafeEqual(hashA, hashB);
}
