import { z } from 'zod';
import { PUSH_ENDPOINT_HEADER } from '../shared/push.ts';
import {
  answerResponseSchema,
  appConfigSchema,
  appStateSchema,
  channelSchema,
  channelsResponseSchema,
  createChannelResponseSchema,
  createKeyResponseSchema,
  errorSchema,
  notificationPageSchema,
  notificationResponseSchema,
  okSchema,
  passkeysResponseSchema,
  sendResponseSchema,
  testPushResponseSchema,
  type AnswerBody,
  type PushSubscriptionInput,
  type SendBody,
  type UpdateChannelBody,
} from '../shared/schemas.ts';
import {
  loginOptionsResponseSchema,
  registrationOptionsResponseSchema,
  type registerVerifyBodySchema,
  type loginVerifyBodySchema,
} from '../shared/webauthn.ts';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const UNAUTHORIZED = 401;
let onUnauthorized: () => void = () => {};

// Lets the app return to the sign-in screen when the session expires.
export function setUnauthorizedHandler(handler: () => void): void {
  onUnauthorized = handler;
}

async function failureFrom(response: Response): Promise<ApiError> {
  const body = errorSchema.safeParse(await response.json().catch(() => null));
  return new ApiError(response.status, body.success ? body.data.error : 'Request failed');
}

async function call<Schema extends z.ZodType>(
  schema: Schema,
  method: Method,
  path: string,
  body?: object,
  headers: Record<string, string> = {},
): Promise<z.output<Schema>> {
  const response = await fetch(`/api${path}`, {
    method,
    cache: 'no-store',
    headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new ApiError(0, 'Network error. Check your connection.');
  });
  if (!response.ok) {
    if (response.status === UNAUTHORIZED) onUnauthorized();
    throw await failureFrom(response);
  }
  return schema.parse(await response.json());
}

type RegisterVerifyBody = z.input<typeof registerVerifyBodySchema>;
type LoginVerifyBody = z.input<typeof loginVerifyBodySchema>;

export const api = {
  state: () => call(appStateSchema, 'GET', '/auth/state'),
  registerOptions: (setupToken: string | undefined) =>
    call(registrationOptionsResponseSchema, 'POST', '/auth/register/options', { setupToken }),
  registerVerify: (body: RegisterVerifyBody) =>
    call(okSchema, 'POST', '/auth/register/verify', body),
  loginOptions: () => call(loginOptionsResponseSchema, 'POST', '/auth/login/options'),
  loginVerify: (body: LoginVerifyBody) => call(okSchema, 'POST', '/auth/login/verify', body),
  logout: () => call(okSchema, 'POST', '/auth/logout'),

  config: () => call(appConfigSchema, 'GET', '/config'),
  setDefaultRetention: (days: number) =>
    call(okSchema, 'PUT', '/settings', { defaultRetentionDays: days }),

  passkeys: () => call(passkeysResponseSchema, 'GET', '/passkeys'),
  removePasskey: (id: string) => call(okSchema, 'DELETE', `/passkeys/${encodeURIComponent(id)}`),

  channels: () => call(channelsResponseSchema, 'GET', '/channels'),
  createChannel: (name: string) => call(createChannelResponseSchema, 'POST', '/channels', { name }),
  updateChannel: (id: string, changes: UpdateChannelBody) =>
    call(z.object({ channel: channelSchema }), 'PATCH', `/channels/${id}`, changes),
  deleteChannel: (id: string) => call(okSchema, 'DELETE', `/channels/${id}`),
  createKey: (channelId: string) =>
    call(createKeyResponseSchema, 'POST', `/channels/${channelId}/keys`),
  revokeKey: (id: string) => call(okSchema, 'DELETE', `/keys/${id}`),
  sendMessage: (channelId: string, body: SendBody, senderEndpoint: string | undefined) =>
    call(
      sendResponseSchema,
      'POST',
      `/channels/${channelId}/messages`,
      body,
      senderEndpoint === undefined ? {} : { [PUSH_ENDPOINT_HEADER]: senderEndpoint },
    ),
  clearChannel: (channelId: string) =>
    call(okSchema, 'DELETE', `/channels/${channelId}/notifications`),

  notifications: (channelId: string | null, before: number | null) => {
    const query = new URLSearchParams();
    if (channelId !== null) query.set('channel', channelId);
    if (before !== null) query.set('before', String(before));
    return call(notificationPageSchema, 'GET', `/notifications?${query}`);
  },
  notification: (id: number) => call(notificationResponseSchema, 'GET', `/notifications/${id}`),
  answer: (askId: number, body: AnswerBody) =>
    call(answerResponseSchema, 'POST', `/notifications/${askId}/answer`, body).then(
      (response) => response.answer,
    ),
  deleteNotification: (id: number) => call(okSchema, 'DELETE', `/notifications/${id}`),

  subscribe: (subscription: PushSubscriptionInput) =>
    call(okSchema, 'POST', '/push/subscribe', subscription),
  unsubscribe: (endpoint: string) => call(okSchema, 'POST', '/push/unsubscribe', { endpoint }),
  testPush: () => call(testPushResponseSchema, 'POST', '/push/test'),
};
