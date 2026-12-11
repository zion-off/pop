import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { GlassToaster } from '@/components/liquid-glass/glass-toast';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { isDocumentationPath } from './documentation/path.ts';
import { navigateToNotification } from './hooks.ts';
import { listenForNotificationTaps } from './lib/push.ts';
import { initColorMode } from './lib/theme.ts';
import './styles.css';

const App = lazy(() => import('./App.tsx').then((m) => ({ default: m.App })));
const DocumentationPage = lazy(() =>
  import('./documentation/DocumentationPage.tsx').then((m) => ({ default: m.DocumentationPage })),
);

initColorMode();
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
      <Suspense fallback={null}>
        {isDocumentationPath(window.location.pathname) ? <DocumentationPage /> : <App />}
      </Suspense>
    </ErrorBoundary>
    <GlassToaster gather={false} />
  </StrictMode>,
);
