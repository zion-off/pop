import { useEffect, useState } from 'react';
import { setUnauthorizedHandler } from './api.ts';
import { ChannelsView } from './components/ChannelsView.tsx';
import { FloatingNav } from './components/FloatingNav.tsx';
import { InstallPrompt } from './components/InstallPrompt.tsx';
import { NotificationPage } from './components/NotificationPage.tsx';
import { NotificationsView } from './components/NotificationsView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { SignIn } from './components/SignIn.tsx';
import { Screen } from './components/Screen.tsx';
import { LoadFailure, NotificationListSkeleton, SkeletonBar } from './components/ui.tsx';
import { stateLoader, useResource, useRoute } from './hooks.ts';
import { needsHomeScreenInstall } from './lib/platform.ts';
import { resyncPush } from './lib/push.ts';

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
        <div className={showingList ? undefined : 'invisible'}>
          <NotificationsView />
        </div>
      )}
      {notificationId !== null && <NotificationPage key={notificationId} id={notificationId} />}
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
      {route === 'notifications' && <NotificationsTab notificationId={notificationId} />}
      {route === 'channels' && <ChannelsView onNavHiddenChange={setChannelPageOpen} />}
      {route === 'settings' && <SettingsView onSignedOut={onSignedOut} />}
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

  if (needsHomeScreenInstall()) return <InstallPrompt />;
  if (state.error !== null && state.data === null) {
    return (
      <main className="px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-10">
        <LoadFailure error={state.error} onRetry={reload} />
      </main>
    );
  }
  if (state.data === null) {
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
        <NotificationListSkeleton />
      </Screen>
    );
  }
  if (!state.data.authenticated) {
    return <SignIn registered={state.data.registered} onAuthenticated={reload} />;
  }
  return <Main onSignedOut={reload} />;
}
