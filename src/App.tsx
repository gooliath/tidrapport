import { useCallback, useEffect, useState } from 'react';
import { Icon, type IconName } from './components/Icon';
import { Splash } from './components/Splash';
import { ToastProvider, useToast } from './components/Toast';
import { UpdatePrompt } from './components/UpdatePrompt';
import { StoreProvider, useStore } from './state/store';
import { syncReminders } from './lib/reminders';
import { requestPersistence } from './lib/storage';
import { CalendarView } from './views/CalendarView';
import { ExportView, type ExportPreset } from './views/ExportView';
import { Onboarding } from './views/Onboarding';
import { ProjectsView } from './views/ProjectsView';
import { SettingsView } from './views/SettingsView';
import { TodayView } from './views/TodayView';

type Route = 'idag' | 'kalender' | 'projekt' | 'exportera' | 'installningar';
const TABS: { route: Route; label: string; icon: IconName }[] = [
  { route: 'idag', label: 'Idag', icon: 'today' },
  { route: 'kalender', label: 'Kalender', icon: 'calendar' },
  { route: 'projekt', label: 'Projekt', icon: 'folder' },
  { route: 'exportera', label: 'Exportera', icon: 'share' },
];

function readRoute(): Route {
  const h = window.location.hash.replace(/^#\/?/, '');
  return (['idag', 'kalender', 'projekt', 'exportera', 'installningar'] as Route[]).includes(h as Route) ? (h as Route) : 'idag';
}

function useRoute(): [Route, (r: Route) => void] {
  const [route, setRoute] = useState<Route>(readRoute);
  useEffect(() => {
    const on = () => setRoute(readRoute());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = useCallback((r: Route) => {
    if (readRoute() !== r) window.location.hash = `/${r}`;
    setRoute(r);
    window.scrollTo({ top: 0 });
  }, []);
  return [route, go];
}

function useTheme(theme: 'auto' | 'light' | 'dark') {
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'auto' && mq.matches);
      root.dataset.theme = dark ? 'dark' : 'light';
      root.style.colorScheme = dark ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1c1f21' : '#f4f1ec');
    };
    apply();
    try {
      localStorage.setItem('tidrapport-theme', theme);
    } catch {
      /* endast för att undvika blinkning vid start */
    }
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
}

function Shell() {
  const { ready, error, settings } = useStore();
  const [route, go] = useRoute();
  const [exportPreset, setExportPreset] = useState<ExportPreset | null>(null);
  const [introOpen, setIntroOpen] = useState(false);
  const toast = useToast();
  useTheme(settings.theme);

  useEffect(() => {
    if (ready && settings.onboardingDone) void requestPersistence();
  }, [ready, settings.onboardingDone]);

  useEffect(() => {
    if (ready && !error) void syncReminders(settings.workdays);
  }, [ready, error, settings.workdays]);

  useEffect(() => {
    const offline = () => toast({ message: 'Du är offline. Allt fungerar som vanligt.' });
    window.addEventListener('offline', offline);
    return () => window.removeEventListener('offline', offline);
  }, [toast]);

  if (!ready) {
    return <div className="splash" aria-busy="true" />;
  }
  if (error) {
    return (
      <div className="fatal">
        <Icon name="warning" size={40} />
        <h1>Något gick fel</h1>
        <p>{error}</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          Försök igen
        </button>
      </div>
    );
  }

  const showOnboarding = !settings.onboardingDone || introOpen;
  const tabRoute = route === 'installningar' ? null : route;

  return (
    <div className="app">
      <main className="main" key={route}>
        {route === 'idag' && (
          <TodayView onOpenSettings={() => go('installningar')} onNavigate={(t) => go(t === 'export' ? 'exportera' : 'installningar')} />
        )}
        {route === 'kalender' && <CalendarView />}
        {route === 'projekt' && (
          <ProjectsView
            onExportProject={(projectId) => {
              setExportPreset({ projectId, nonce: Date.now() });
              go('exportera');
            }}
          />
        )}
        {route === 'exportera' && <ExportView preset={exportPreset} />}
        {route === 'installningar' && <SettingsView onBack={() => go('idag')} onShowIntro={() => setIntroOpen(true)} />}
      </main>

      <nav className="tabbar" aria-label="Huvudmeny">
        {TABS.map((t) => (
          <button
            key={t.route}
            type="button"
            className={`tab${tabRoute === t.route ? ' is-active' : ''}`}
            aria-current={tabRoute === t.route ? 'page' : undefined}
            onClick={() => {
              if (t.route !== 'exportera') setExportPreset(null);
              go(t.route);
            }}
          >
            <Icon name={t.icon} size={26} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      {showOnboarding && <Onboarding onDone={() => setIntroOpen(false)} />}
      <UpdatePrompt />
    </div>
  );
}

function WithSplash() {
  const { ready } = useStore();
  return (
    <>
      <Shell />
      <Splash ready={ready} />
    </>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <ToastProvider>
        <WithSplash />
      </ToastProvider>
    </StoreProvider>
  );
}
