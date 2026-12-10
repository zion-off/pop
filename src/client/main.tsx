import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { IconContext } from '@phosphor-icons/react';
import { GlassToaster } from '@/components/liquid-glass/glass-toast';
import { App } from './App.tsx';
import { DocumentationPage } from './documentation/DocumentationPage.tsx';
import { isDocumentationPath } from './documentation/path.ts';
import { navigateToNotification } from './hooks.ts';
import { listenForNotificationTaps } from './lib/push.ts';
import { initColorMode } from './lib/theme.ts';
import './styles.css';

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
    <IconContext.Provider value={{ weight: 'bold' }}>
      {isDocumentationPath(window.location.pathname) ? <DocumentationPage /> : <App />}
      <GlassToaster gather={false} />
    </IconContext.Provider>
  </StrictMode>,
);
