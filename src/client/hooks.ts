import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { z } from 'zod';
import { notificationPath, swMessageSchema } from '../shared/push.ts';
import type { NotificationPage, StoredNotification } from '../shared/schemas.ts';
import { ApiError, api } from './api.ts';
import { readPushStatus } from './lib/push.ts';
import { dismissChannelFromTray, dismissFromTray } from './lib/tray.ts';

export type Resource<T> = {
  data: T | null;
  error: string | null;
  // The HTTP status of the last failure, or null when it had none.
  errorStatus: number | null;
  loading: boolean;
  reload: () => void;
};

export type ResourceLoader<T> = {
  load: () => Promise<T>;
  readCache: () => T | null;
  writeCache: (value: T) => void;
};

export function createResourceLoader<T>(load: () => Promise<T>): ResourceLoader<T> {
  let cached: T | null = null;
  return {
    load,
    readCache: () => cached,
    writeCache: (value: T) => {
      cached = value;
    },
  };
}

export const stateLoader = createResourceLoader(api.state);
export const channelsLoader = createResourceLoader(api.channels);
export const configLoader = createResourceLoader(api.config);
export const passkeysLoader = createResourceLoader(api.passkeys);
export const pushStatusLoader = createResourceLoader(readPushStatus);

// Keeps showing the previous data while a reload is in flight.
export function useResource<T>(loader: ResourceLoader<T>): Resource<T> {
  const [data, setData] = useState<T | null>(() => loader.readCache());
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [loading, setLoading] = useState(() => loader.readCache() === null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    setLoading(true);
    loader
      .load()
      .then((result) => {
        if (!current) return;
        loader.writeCache(result);
        setData(result);
        setError(null);
        setErrorStatus(null);
      })
      .catch((failure: Error) => {
        if (!current) return;
        setError(failure.message);
        setErrorStatus(failure instanceof ApiError ? failure.status : null);
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [loader, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return { data, error, errorStatus, loading, reload };
}

export type Action = {
  run: (task: () => Promise<void>) => Promise<void>;
  pending: boolean;
  error: string | null;
};

export function useAction(): Action {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback((task: () => Promise<void>) => {
    setPending(true);
    setError(null);
    return task()
      .catch((failure: Error) => setError(failure.message))
      .finally(() => setPending(false));
  }, []);

  return { run, pending, error };
}

// Calls back when the user returns to the app or a push arrives while it is open.
export function useRefreshTriggers(refresh: () => void): void {
  const latest = useRef(refresh);
  latest.current = refresh;

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') latest.current();
    };
    const onMessage = (event: MessageEvent) => {
      const message = swMessageSchema.safeParse(event.data);
      if (message.success && message.data.type === 'notification-received') latest.current();
    };
    document.addEventListener('visibilitychange', onVisible);
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      navigator.serviceWorker?.removeEventListener('message', onMessage);
    };
  }, []);
}

export type PagedNotifications = {
  items: StoredNotification[];
  hasMore: boolean;
  loading: boolean;
  error: string | null;
  refresh: () => void;
  loadMore: () => void;
};

type NotificationFilter = (item: StoredNotification) => boolean;

const notificationPageCache = new Map<string | null, NotificationPage>();
const removalListeners = new Set<(isRemoved: NotificationFilter) => void>();
let listMutationVersion = 0;

// Drops removed notifications from every list, mounted or cached, that shows them.
function dropFromLists(isRemoved: NotificationFilter): void {
  listMutationVersion += 1;
  for (const [channelId, page] of notificationPageCache) {
    notificationPageCache.set(channelId, {
      ...page,
      items: page.items.filter((item) => !isRemoved(item)),
    });
  }
  for (const listener of removalListeners) listener(isRemoved);
}

// Deletes a notification and removes it from the lists and the system tray.
export async function deleteNotification(id: number): Promise<void> {
  await api.deleteNotification(id);
  dropFromLists((item) => item.id === id);
  void dismissFromTray(id);
}

// Deletes every notification in a channel and removes them from the lists and the system tray.
export async function clearChannelNotifications(channelId: string): Promise<void> {
  await api.clearChannel(channelId);
  dropFromLists((item) => item.channelId === channelId);
  void dismissChannelFromTray(channelId);
}

export function usePagedNotifications(channelId: string | null): PagedNotifications {
  const cached = notificationPageCache.get(channelId);
  const [items, setItems] = useState<StoredNotification[]>(cached?.items ?? []);
  const [nextBefore, setNextBefore] = useState<number | null>(cached?.nextBefore ?? null);
  const [loading, setLoading] = useState(cached === undefined);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const fetchPage = useCallback(
    (before: number | null) => {
      const id = ++requestId.current;
      const mutationVersion = listMutationVersion;
      setLoading(true);
      api
        .notifications(channelId, before)
        .then((page: NotificationPage) => {
          if (id !== requestId.current || mutationVersion !== listMutationVersion) return;
          if (before === null) {
            notificationPageCache.set(channelId, page);
            setItems(page.items);
          } else {
            setItems((previous) => [...previous, ...page.items]);
          }
          setNextBefore(page.nextBefore);
          setError(null);
        })
        .catch((failure: Error) => {
          if (id === requestId.current) setError(failure.message);
        })
        .finally(() => {
          if (id === requestId.current) setLoading(false);
        });
    },
    [channelId],
  );

  const refresh = useCallback(() => fetchPage(null), [fetchPage]);

  useEffect(() => {
    const existing = notificationPageCache.get(channelId);
    setItems(existing?.items ?? []);
    setNextBefore(existing?.nextBefore ?? null);
    refresh();
    return () => {
      // Invalidates any request still in flight so unmounting never writes stale data to the cache.
      requestId.current += 1;
    };
  }, [channelId, refresh]);

  useRefreshTriggers(refresh);

  const loadMore = useCallback(() => {
    if (nextBefore !== null) fetchPage(nextBefore);
  }, [fetchPage, nextBefore]);

  useEffect(() => {
    const onRemoved = (isRemoved: NotificationFilter) =>
      setItems((previous) => previous.filter((item) => !isRemoved(item)));
    removalListeners.add(onRemoved);
    return () => {
      removalListeners.delete(onRemoved);
    };
  }, []);

  return { items, hasMore: nextBefore !== null, loading, error, refresh, loadMore };
}

export const ROUTES = ['notifications', 'channels', 'settings'] as const;
export const routeSchema = z.enum(ROUTES);
export type Route = z.infer<typeof routeSchema>;

export const ROUTE_LABELS: Record<Route, string> = {
  notifications: 'Notifications',
  channels: 'Channels',
  settings: 'Settings',
};

export type AppLocation = { route: Route; notificationId: number | null };

const notificationIdSchema = z.coerce.number().int().positive();

// `#/notifications/<id>` opens one notification; anything unknown falls back to the list.
function locationFromHash(hash: string): AppLocation {
  const [name, id] = hash.replace(/^#\/?/, '').split('/');
  const route = routeSchema.safeParse(name);
  if (!route.success) return { route: 'notifications', notificationId: null };
  const parsedId = notificationIdSchema.safeParse(id);
  return {
    route: route.data,
    notificationId: route.data === 'notifications' && parsedId.success ? parsedId.data : null,
  };
}

function subscribeToHash(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export function useRoute(): AppLocation {
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash);
  return locationFromHash(hash);
}

// Tabs are peers, so switching replaces the history entry: the back gesture never moves
// between them.
export function navigateToRoute(route: Route): void {
  window.location.replace(`#/${route}`);
}

export function navigateToNotification(id: number): void {
  window.location.hash = notificationPath(id);
}

// Marks a notification's history entry as sitting directly on top of the list.
const overListSchema = z.object({ overList: z.literal(true) });

export function openNotificationFromList(id: number): void {
  navigateToNotification(id);
  window.history.replaceState({ overList: true }, '');
}

// Steps back to the list when the notification was opened over it, so no duplicate list entry is
// left behind. Otherwise, as after a lock-screen tap, it replaces the entry with the list.
export function closeNotification(): void {
  if (overListSchema.safeParse(window.history.state).success) window.history.back();
  else navigateToRoute('notifications');
}
