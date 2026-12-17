import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { navigateToNotification, stateLoader } from './hooks.ts';
import { consumeLaunchNotification, listenForNotificationTaps } from './lib/push.ts';
import { initColorMode } from './lib/theme.ts';
import './styles.css';

const GlassToaster = lazy(() =>
  import('@/components/liquid-glass/glass-toast').then((m) => ({ default: m.GlassToaster })),
);

initColorMode();
stateLoader.preload();
consumeLaunchNotification(navigateToNotification);
listenForNotificationTaps(navigateToNotification);

// The service worker is bundled at build time, so it only exists in production builds.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .register('/sw.js', { type: 'module' })
    .catch((error: Error) => console.error('service worker registration failed', error.message));
}

const root = document.getElementById('root');
if (root === null) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
    <Suspense fallback={null}>
      <GlassToaster gather={false} />
    </Suspense>
  </StrictMode>,
);
