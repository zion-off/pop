import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { api } from '../api.ts';

const USER_CANCELLED = 'NotAllowedError';

function friendly(error: Error): Error {
  return error.name === USER_CANCELLED
    ? new Error('Cancelled or timed out. Try again.')
    : new Error(error.message);
}

export async function registerPasskey(setupToken: string | undefined): Promise<void> {
  const { challengeId, options } = await api.registerOptions(setupToken);
  const response = await startRegistration({ optionsJSON: options }).catch((error: Error) => {
    throw friendly(error);
  });
  await api.registerVerify({ challengeId, response });
}

export async function signIn(): Promise<void> {
  const { challengeId, options } = await api.loginOptions();
  const response = await startAuthentication({ optionsJSON: options }).catch((error: Error) => {
    throw friendly(error);
  });
  await api.loginVerify({ challengeId, response });
}
