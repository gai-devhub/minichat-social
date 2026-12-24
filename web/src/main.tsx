/** @jsxImportSource react */
import { createRoot } from 'react-dom/client';

import { AuthProvider } from './lib/context';
import { AppRoot } from './AppRoot';
import { ThemeProvider } from './lib/ThemeContext';
import { ToastProvider } from './components/common/Toast';
import { WorkspaceProvider } from './lib/socialStore';

import './styles.css';
import './styles.app.css';
import './styles.settings.css';

if (navigator.userAgent.includes('Electron')) {
  document.documentElement.classList.add('is-desktop');
}

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('The MiniChat app root element is missing');
}

createRoot(rootElement).render(
  <ThemeProvider>
    <AuthProvider>
      <ToastProvider>
        <WorkspaceProvider>
          <AppRoot />
        </WorkspaceProvider>
      </ToastProvider>
    </AuthProvider>
  </ThemeProvider>,
);
