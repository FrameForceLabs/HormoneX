import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { actions } from './data/store';
import './styles/index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// Offline-Fähigkeit (PWA). Nur im fertigen Build, nur über HTTPS und nicht in
// einer eingebetteten Vorschau (iframe).
if ('serviceWorker' in navigator && import.meta.env.PROD && window.isSecureContext && window.top === window.self) {
  import('virtual:pwa-register')
    .then(({ registerSW }) => {
      const updateSW = registerSW({
        onNeedRefresh() {
          actions.setUpdate(() => void updateSW(true));
        }
      });
    })
    .catch(() => {
      /* ohne Service Worker läuft die App trotzdem */
    });
}
