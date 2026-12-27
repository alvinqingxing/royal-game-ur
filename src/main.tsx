import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { initPWAInstallCapture } from './hooks/usePWAInstall';
import './index.css';

// Capture beforeinstallprompt before React mounts (critical when mobile header starts hidden)
initPWAInstallCapture();

// Register PWA service worker with silent auto-update in production
if (typeof window !== 'undefined' && import.meta.env.PROD) {
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
