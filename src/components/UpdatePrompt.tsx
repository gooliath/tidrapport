import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Icon } from './Icon';

/**
 * Visar en diskret banderoll när en ny version finns. Uppdateringen byter bara appens
 * filer i service workerns cache – IndexedDB med tidrapporterna lämnas orörd.
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      // Leta efter uppdateringar när appen öppnas igen och en gång i timmen.
      const check = () => {
        if (navigator.onLine) void registration.update().catch(() => undefined);
      };
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
      window.setInterval(check, 60 * 60 * 1000);
    },
  });

  useEffect(() => {
    if (!offlineReady) return;
    const t = window.setTimeout(() => setOfflineReady(false), 4000);
    return () => window.clearTimeout(t);
  }, [offlineReady, setOfflineReady]);

  if (needRefresh) {
    return (
      <div className="update-banner" role="status">
        <Icon name="download" size={20} />
        <span>En ny version av Tidrapport finns.</span>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => void updateServiceWorker(true)}>
          Uppdatera
        </button>
        <button type="button" className="icon-btn" aria-label="Senare" onClick={() => setNeedRefresh(false)}>
          <Icon name="close" size={18} />
        </button>
      </div>
    );
  }
  if (offlineReady) {
    return (
      <div className="update-banner" role="status">
        <Icon name="check" size={20} />
        <span>Appen är redo att användas offline.</span>
        <button type="button" className="icon-btn" aria-label="Stäng" onClick={() => setOfflineReady(false)}>
          <Icon name="close" size={18} />
        </button>
      </div>
    );
  }
  return null;
}
