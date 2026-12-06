import { useEffect } from 'react';
import { api, setUnauthorizedHandler } from './api.ts';
import { ChannelsView } from './components/ChannelsView.tsx';
import { InstallPrompt } from './components/InstallPrompt.tsx';
import { NotificationsView } from './components/NotificationsView.tsx';
import { PushBanner } from './components/PushBanner.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { SignIn } from './components/SignIn.tsx';
import { LoadFailure } from './components/ui.tsx';
import { ROUTES, useResource, useRoute, type Route } from './hooks.ts';
import { needsHomeScreenInstall } from './lib/platform.ts';
import { resyncPush } from './lib/push.ts';

const ROUTE_LABELS: Record<Route, string> = {
  notifications: 'Notifications',
  channels: 'Channels',
  settings: 'Settings',
};

function Main({ onSignedOut }: { onSignedOut: () => void }) {
  const route = useRoute();

  useEffect(() => {
    resyncPush().catch((error: Error) => console.error('push resync failed', error.message));
  }, []);

  return (
    <main>
      <nav aria-label="Main">
        {ROUTES.map((name) => (
          <a key={name} href={`#/${name}`} aria-current={route === name ? 'page' : undefined}>
            {ROUTE_LABELS[name]}
          </a>
        ))}
      </nav>
      <PushBanner />
      <h1>{ROUTE_LABELS[route]}</h1>
      {route === 'notifications' && <NotificationsView />}
      {route === 'channels' && <ChannelsView />}
      {route === 'settings' && <SettingsView onSignedOut={onSignedOut} />}
    </main>
  );
}

export function App() {
  const state = useResource(api.state);
  const { reload } = state;

  useEffect(() => {
    setUnauthorizedHandler(reload);
  }, [reload]);

  if (needsHomeScreenInstall()) return <InstallPrompt />;
  if (state.error !== null && state.data === null) {
    return (
      <main>
        <LoadFailure error={state.error} onRetry={reload} />
      </main>
    );
  }
  if (state.data === null)
    return (
      <main>
        <p>Loading…</p>
      </main>
    );
  if (!state.data.authenticated) {
    return <SignIn registered={state.data.registered} onAuthenticated={reload} />;
  }
  return <Main onSignedOut={reload} />;
}
