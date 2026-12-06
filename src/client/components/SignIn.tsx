import { useState, type FormEvent } from 'react';
import { useAction } from '../hooks.ts';
import { registerPasskey, signIn } from '../lib/passkeys.ts';
import { ErrorText } from './ui.tsx';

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
    <main>
      <h1>pop</h1>
      <form onSubmit={submit}>
        {registered ? (
          <p>Sign in with Face ID.</p>
        ) : (
          <>
            <p>First-time setup. Enter the setup token, then register this device.</p>
            <label>
              Setup token
              <input
                type="password"
                value={setupToken}
                onChange={(event) => setSetupToken(event.target.value)}
                autoComplete="off"
                required
              />
            </label>
          </>
        )}
        <button type="submit" disabled={action.pending}>
          {registered ? 'Sign in' : 'Register with Face ID'}
        </button>
        <ErrorText message={action.error} />
      </form>
    </main>
  );
}
