import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import {
  attemptOneTimeChunkRecovery,
  installGlobalSelfHealingHandlers,
} from './utils/selfHealing.ts';
import './index.css';

// Shield users from third-party script/extension noise & record real errors for Owner
installGlobalSelfHealingHandlers();

// Auto-recover (loop-guarded) if a stale cached PWA attempts to preload an outdated asset chunk
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  if (!attemptOneTimeChunkRecovery('vite:preloadError dynamic chunk')) {
    window.location.reload();
  }
});

if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        // Check for updated app builds silently in the background when user returns to app
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            void registration.update().catch(() => {});
          }
        });
      },
      onRegisterError() {
        // Ignore SW registration errors in restricted previews/iframes
      },
    });
  } else {
    // Clean up any stale dev-mode service workers so restarts never serve outdated chunks
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
