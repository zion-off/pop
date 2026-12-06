import { useState, type FormEvent } from 'react';
import { FingerprintIcon } from '@phosphor-icons/react';
import { useAction } from '../hooks.ts';
import { registerPasskey, signIn } from '../lib/passkeys.ts';
import { Button, ErrorBanner, SecretInput } from './ui.tsx';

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
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-6 px-4 pt-[calc(2.5rem+env(safe-area-inset-top))] pb-[calc(2.5rem+env(safe-area-inset-bottom))]">
      <div className="grid gap-1.5">
        <h1 className="text-[24px] font-semibold text-ink">
          {registered ? 'Sign in' : 'First-time setup'}
        </h1>
        <p className="text-[15px] text-ink-secondary">
          {registered
            ? 'Sign in with Face ID to view your notifications.'
            : 'Enter the setup token, then register this device with Face ID.'}
        </p>
      </div>

      <form onSubmit={submit} className="grid gap-4">
        {!registered && (
          <SecretInput
            label="Setup token"
            value={setupToken}
            onValueChange={setSetupToken}
            autoComplete="off"
            required
          />
        )}
        <ErrorBanner message={action.error} />
        <div className="flex">
          <Button
            type="submit"
            variant="primary"
            loading={action.pending}
            disabled={!registered && setupToken.trim() === ''}
          >
            <FingerprintIcon size={18} />
            {registered ? 'Sign in' : 'Register with Face ID'}
          </Button>
        </div>
      </form>
    </main>
  );
}
