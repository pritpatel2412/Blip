import React, { Suspense, lazy, useEffect, useState } from 'react';
import { PetOverlay } from './PetOverlay';

const DashboardApp = lazy(() =>
  import('./DashboardApp').then((m) => ({ default: m.DashboardApp }))
);
const Onboarding = lazy(() =>
  import('./Onboarding').then((m) => ({ default: m.Onboarding }))
);
const SettingsView = lazy(() =>
  import('./SettingsView').then((m) => ({ default: m.SettingsView }))
);

const getRouteFromHash = () => {
  const hash = window.location.hash.replace('#', '');
  if (hash === 'overlay') return 'overlay';
  if (hash === 'onboarding') return 'onboarding';
  if (hash === 'settings' || hash === 'settings:diagnostics') return hash;
  return 'dashboard';
};

const ShellFallback = <div style={{ minHeight: '100vh', background: '#050507' }} />;

const WindowApp: React.FC<{ initialRoute: string }> = ({ initialRoute }) => {
  const [route, setRoute] = useState<string>(initialRoute);
  const [hasConsented, setHasConsented] = useState<boolean | null>(null);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(getRouteFromHash());
    };
    window.addEventListener('hashchange', onHashChange);

    let unsubNav = () => {};
    if (window.electronAPI) {
      window.electronAPI.getSettings().then((s) => {
        if (s) setHasConsented(s.hasConsented);
      });
      unsubNav = window.electronAPI.onNavigate((targetRoute) => {
        setRoute(targetRoute);
      });
    }

    return () => {
      window.removeEventListener('hashchange', onHashChange);
      unsubNav();
    };
  }, []);

  if (route === 'onboarding' || hasConsented === false) {
    return (
      <Suspense fallback={ShellFallback}>
        <Onboarding
          onComplete={() => {
            setHasConsented(true);
            setRoute('dashboard');
          }}
        />
      </Suspense>
    );
  }

  if (route === 'settings' || route === 'settings:diagnostics') {
    return (
      <Suspense fallback={ShellFallback}>
        <SettingsView
          onClose={() => setRoute('dashboard')}
          initialOpenDiagnostics={route === 'settings:diagnostics'}
        />
      </Suspense>
    );
  }

  return (
    <Suspense fallback={ShellFallback}>
      <DashboardApp onOpenSettings={() => setRoute('settings')} />
    </Suspense>
  );
};

export const App: React.FC = () => {
  const initialRoute = getRouteFromHash();
  if (initialRoute === 'overlay') {
    return <PetOverlay />;
  }
  return <WindowApp initialRoute={initialRoute} />;
};
