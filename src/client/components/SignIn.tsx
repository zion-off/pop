import { useState, type FormEvent } from 'react';
import { useAction } from '../hooks.ts';
import { registerPasskey, signIn } from '../lib/passkeys.ts';
import { FaceIdIcon } from './icons.tsx';
import { ErrorBanner, SecretInput } from './ui.tsx';

type Props = { registered: boolean; onAuthenticated: () => void };

export function SignIn({ registered, onAuthenticated }: Props) {
  const [setupToken, setSetupToken] = useState('');
  const action = useAction();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void action.run(async () => {
      if (registered) await signIn();
      else await registerPasskey(setupToken.trim());
      onAuthenticated();
    });
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 pt-[env(safe-area-inset-top)] pb-[calc(4rem+env(safe-area-inset-bottom))]">
      <form onSubmit={submit} className="grid justify-items-center gap-3 text-center">
        <span className="mb-3 text-accent">
          <FaceIdIcon size={64} />
        </span>
        <h1 className="text-[28px] leading-tight font-bold tracking-tight text-ink">
          {registered ? 'Sign In' : 'First-Time Setup'}
        </h1>
        <p className="max-w-[17rem] text-[15px] text-ink-secondary">
          {registered
            ? 'Unlock with your passkey to view your notifications.'
            : 'Enter the setup token, then create a passkey for this device.'}
        </p>
        {!registered && (
          <div className="mt-3 w-full text-left">
            <SecretInput
              label="Setup token"
              value={setupToken}
              onValueChange={setSetupToken}
              autoComplete="off"
              required
            />
          </div>
        )}
        <ErrorBanner message={action.error} />
        <button
          type="submit"
          disabled={action.pending || (!registered && setupToken.trim() === '')}
          className="mt-3 min-h-11 rounded-full bg-surface-subtle px-6 text-[17px] font-semibold text-ink active:opacity-60 disabled:opacity-40"
        >
          {registered ? 'Unlock' : 'Continue'}
        </button>
      </form>
    </main>
  );
}
