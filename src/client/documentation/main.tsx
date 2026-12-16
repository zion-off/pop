import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initColorMode } from '../lib/theme.ts';
import '../styles.css';
import { DocumentationPage } from './DocumentationPage.tsx';

initColorMode();

const root = document.getElementById('root');
if (root === null) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <DocumentationPage />
  </StrictMode>,
);
