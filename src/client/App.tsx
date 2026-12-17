import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { GlassSuspend } from '@/components/liquid-glass/glass-layer';
import { setUnauthorizedHandler } from './api.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { FloatingNav } from './components/FloatingNav.tsx';
import { NotificationsView } from './components/NotificationsView.tsx';
import { Screen } from './components/Screen.tsx';
import {
  ChannelListSkeleton,
  LoadFailure,
  NotificationListSkeleton,
  SkeletonBar,
} from './components/ui.tsx';
import { stateLoader, useResource, useRoute } from './hooks.ts';
import { needsHomeScreenInstall } from './lib/platform.ts';
import { resyncPush } from './lib/push.ts';

const ChannelsView = lazy(() =>
  import('./components/ChannelsView.tsx').then((m) => ({ default: m.ChannelsView })),
);
const InstallPrompt = lazy(() =>
  import('./components/InstallPrompt.tsx').then((m) => ({ default: m.InstallPrompt })),
);
const NotificationPage = lazy(() =>
  import('./components/NotificationPage.tsx').then((m) => ({ default: m.NotificationPage })),
);
const SettingsView = lazy(() =>
  import('./components/SettingsView.tsx').then((m) => ({ default: m.SettingsView })),
);
const SignIn = lazy(() => import('./components/SignIn.tsx').then((m) => ({ default: m.SignIn })));

function ScreenSkeleton({ children }: { children?: ReactNode }) {
  return (
    <Screen
      gap={4}
      header={
        <div className="flex min-h-11 items-center justify-between gap-2" aria-hidden="true">
          <SkeletonBar width="10rem" height={22} />
          <div className="size-10 rounded-full bg-surface-subtle" />
        </div>
      }
    >
      {children}
    </Screen>
  );
}

// Exists only while the Notifications tab is open. The list mounts the first time it is shown,
// then stays mounted under an open notification so going back keeps its scroll and grouping.
// A notification opened from the lock screen loads alone; the list loads on the way back.
function NotificationsTab({ notificationId }: { notificationId: number | null }) {
  const showingList = notificationId === null;
  const [listMounted, setListMounted] = useState(showingList);
  if (showingList && !listMounted) setListMounted(true);

  return (
    <>
      {listMounted && (
        <GlassSuspend suspended={!showingList}>
          <div className={showingList ? undefined : 'invisible'}>
            <NotificationsView active={showingList} />
          </div>
        </GlassSuspend>
      )}
      {notificationId !== null && (
        <Suspense fallback={<ScreenSkeleton />}>
          <NotificationPage key={notificationId} id={notificationId} />
        </Suspense>
      )}
    </>
  );
}

function Main({ onSignedOut }: { onSignedOut: () => void }) {
  const { route, notificationId } = useRoute();
  const [channelPageOpen, setChannelPageOpen] = useState(false);

  useEffect(() => {
    resyncPush().catch((error: Error) => console.error('push resync failed', error.message));
  }, []);

  return (
    <>
      <ErrorBoundary resetKey={`${route}:${notificationId ?? ''}`}>
        {route === 'notifications' && <NotificationsTab notificationId={notificationId} />}
        {route === 'channels' && (
          <Suspense
            fallback={
              <ScreenSkeleton>
                <ChannelListSkeleton />
              </ScreenSkeleton>
            }
          >
            <ChannelsView onNavHiddenChange={setChannelPageOpen} />
          </Suspense>
        )}
        {route === 'settings' && (
          <Suspense fallback={<ScreenSkeleton />}>
            <SettingsView onSignedOut={onSignedOut} />
          </Suspense>
        )}
      </ErrorBoundary>
      {/* Hidden on a notification or channel page, like a tab bar on a detail screen. */}
      {notificationId === null && !(route === 'channels' && channelPageOpen) && (
        <FloatingNav route={route} />
      )}
    </>
  );
}

export function App() {
  const state = useResource(stateLoader);
  const { reload } = state;

  useEffect(() => {
    setUnauthorizedHandler(reload);
  }, [reload]);

  if (needsHomeScreenInstall()) {
    return (
      <Suspense fallback={null}>
        <InstallPrompt />
      </Suspense>
    );
  }
  if (state.error !== null && state.data === null) {
    return (
      <main className="px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-10">
        <LoadFailure error={state.error} onRetry={reload} />
      </main>
    );
  }
  if (state.data === null) {
    return (
      <ScreenSkeleton>
        <NotificationListSkeleton />
      </ScreenSkeleton>
    );
  }
  if (!state.data.authenticated) {
    return (
      <Suspense fallback={null}>
        <SignIn registered={state.data.registered} onAuthenticated={reload} />
      </Suspense>
    );
  }
  return <Main onSignedOut={reload} />;
}
