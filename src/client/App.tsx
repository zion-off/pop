import { useEffect } from 'react';
import { setUnauthorizedHandler } from './api.ts';
import { ChannelsView } from './components/ChannelsView.tsx';
import { FloatingNav } from './components/FloatingNav.tsx';
import { InstallPrompt } from './components/InstallPrompt.tsx';
import { NotificationsView } from './components/NotificationsView.tsx';
import { PushBanner } from './components/PushBanner.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { SignIn } from './components/SignIn.tsx';
import { LoadFailure, NotificationListSkeleton } from './components/ui.tsx';
import { ROUTE_LABELS, stateLoader, useResource, useRoute } from './hooks.ts';
import { needsHomeScreenInstall } from './lib/platform.ts';
import { resyncPush } from './lib/push.ts';

function Main({ onSignedOut }: { onSignedOut: () => void }) {
  const route = useRoute();

  useEffect(() => {
    resyncPush().catch((error: Error) => console.error('push resync failed', error.message));
  }, []);

  return (
    <div className="min-h-dvh overflow-x-clip bg-surface">
      <main className="mx-auto grid max-w-lg grid-cols-[minmax(0,1fr)] gap-5 px-4 pt-[calc(1.75rem+env(safe-area-inset-top))] pb-[calc(6rem+env(safe-area-inset-bottom))]">
        <h1 className="sr-only">{ROUTE_LABELS[route]}</h1>
        <PushBanner />
        {route === 'notifications' && <NotificationsView />}
        {route === 'channels' && <ChannelsView />}
        {route === 'settings' && <SettingsView onSignedOut={onSignedOut} />}
      </main>

      <FloatingNav route={route} />
    </div>
  );
}

export function App() {
  const state = useResource(stateLoader);
  const { reload } = state;

  useEffect(() => {
    setUnauthorizedHandler(reload);
  }, [reload]);

  if (needsHomeScreenInstall()) return <InstallPrompt />;
  if (state.error !== null && state.data === null) {
    return (
      <main className="mx-auto max-w-lg px-4 pt-[calc(2.5rem+env(safe-area-inset-top))] pb-10">
        <LoadFailure error={state.error} onRetry={reload} />
      </main>
    );
  }
  if (state.data === null) {
    return (
      <div className="min-h-dvh bg-surface">
        <main className="mx-auto grid max-w-lg gap-5 px-4 pt-[calc(1.75rem+env(safe-area-inset-top))] pb-[calc(6rem+env(safe-area-inset-bottom))]">
          <div className="grid gap-4">
            <div className="flex min-h-10 items-center justify-between gap-2" aria-hidden="true">
              <div className="h-9 w-40 rounded-lg bg-surface-subtle" />
              <div className="size-10" />
            </div>
            <NotificationListSkeleton />
          </div>
        </main>
      </div>
    );
  }
  if (!state.data.authenticated) {
    return <SignIn registered={state.data.registered} onAuthenticated={reload} />;
  }
  return <Main onSignedOut={reload} />;
}
