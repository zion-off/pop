export const KEY_ID_HEADER = 'X-Pop-Key-Id';

export function isWebSocketUpgrade(headers: Headers): boolean {
  return headers.get('Upgrade')?.toLowerCase() === 'websocket';
}
