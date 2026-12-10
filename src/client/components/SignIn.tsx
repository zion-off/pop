import { useState } from 'react';
import { GlassActionButton } from '@/components/liquid-glass/glass-action-button';
import { toast } from '@/components/liquid-glass/glass-toast';
import { registerPasskey, signIn } from '../lib/passkeys.ts';
import { FaceIdIcon } from './icons.tsx';
import { SecretInput } from './ui.tsx';

type Props = { registered: boolean; onAuthenticated: () => void };

export function SignIn({ registered, onAuthenticated }: Props) {
  const [setupToken, setSetupToken] = useState('');
  const authenticate = () => (registered ? signIn() : registerPasskey(setupToken.trim()));

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 pt-[env(safe-area-inset-top)] pb-[calc(4rem+env(safe-area-inset-bottom))]">
      <form
        onSubmit={(event) => event.preventDefault()}
        className="grid justify-items-center gap-3 text-center"
      >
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
        <GlassActionButton
          type="submit"
          material="tinted"
          size="lg"
          className="mt-3 bg-accent text-on-accent"
          disabled={!registered && setupToken.trim() === ''}
          pendingLabel={registered ? 'Unlocking' : 'Creating passkey'}
          successLabel="Welcome"
          errorLabel="Try Again"
          sweep={{ change: onAuthenticated }}
          onAction={authenticate}
          onActionError={(failure) =>
            toast.error(failure instanceof Error ? failure.message : 'Sign-in failed.')
          }
        >
          {registered ? 'Unlock' : 'Continue'}
        </GlassActionButton>
      </form>
    </main>
  );
}
