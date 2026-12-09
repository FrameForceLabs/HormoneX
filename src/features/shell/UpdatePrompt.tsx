import { useEffect, useState } from 'react';
import { Icon } from '../../ui/Icon';

/** Service-Worker: Update erst nach Zustimmung aktivieren. Daten liegen in IndexedDB und bleiben unberührt. */
export function UpdatePrompt() {
  const [update, setUpdate] = useState<null | ((reload?: boolean) => Promise<void>)>(null);
  useEffect(() => {
    if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
    let cancelled = false;
    import('virtual:pwa-register').then(({ registerSW }) => {
      if (cancelled) return;
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() { setUpdate(() => updateSW); }
      });
    }).catch(() => { /* ohne SW weiter nutzbar */ });
    return () => { cancelled = true; };
  }, []);
  if (!update) return null;
  return (
    <div className="toasts" style={{ zIndex: 95 }}>
      <div className="toast" role="alert">
        <Icon name="download" className="accent" />
        <span className="grow">Neue Version bereit. Deine Daten bleiben erhalten.</span>
        <button className="btn primary sm" onClick={() => void update(true)}>Aktualisieren</button>
      </div>
    </div>
  );
}
