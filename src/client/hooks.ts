import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { swMessageSchema } from '../shared/push.ts';
import type { NotificationPage, StoredNotification } from '../shared/schemas.ts';
import { api } from './api.ts';

export type Resource<T> = {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
};

// Keeps showing the previous data while a reload is in flight.
export function useResource<T>(load: () => Promise<T>): Resource<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    setLoading(true);
    load()
      .then((result) => {
        if (!current) return;
        setData(result);
        setError(null);
      })
      .catch((failure: Error) => {
        if (current) setError(failure.message);
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [load, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return { data, error, loading, reload };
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
      if (swMessageSchema.safeParse(event.data).success) latest.current();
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
  remove: (id: number) => Promise<void>;
};

export function usePagedNotifications(channelId: string | null): PagedNotifications {
  const [items, setItems] = useState<StoredNotification[]>([]);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const fetchPage = useCallback(
    (before: number | null) => {
      const id = ++requestId.current;
      setLoading(true);
      api
        .notifications(channelId, before)
        .then((page: NotificationPage) => {
          if (id !== requestId.current) return;
          setItems((previous) => (before === null ? page.items : [...previous, ...page.items]));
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
    setItems([]);
    setNextBefore(null);
    refresh();
  }, [refresh]);

  useRefreshTriggers(refresh);

  const loadMore = useCallback(() => {
    if (nextBefore !== null) fetchPage(nextBefore);
  }, [fetchPage, nextBefore]);

  const remove = useCallback(async (id: number) => {
    await api.deleteNotification(id);
    setItems((previous) => previous.filter((item) => item.id !== id));
  }, []);

  return { items, hasMore: nextBefore !== null, loading, error, refresh, loadMore, remove };
}

export const ROUTES = ['notifications', 'channels', 'settings'] as const;
export type Route = (typeof ROUTES)[number];

function routeFromHash(hash: string): Route {
  const name = hash.replace(/^#\/?/, '');
  return ROUTES.find((route) => route === name) ?? 'notifications';
}

function subscribeToHash(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash);
  return routeFromHash(hash);
}
