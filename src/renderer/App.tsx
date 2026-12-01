import React, { useEffect, useState } from 'react';
import { PetOverlay } from './PetOverlay';
import { DashboardApp } from './DashboardApp';
import { Onboarding } from './Onboarding';
import { SettingsView } from './SettingsView';

export const App: React.FC = () => {
  const getInitialRoute = () => {
    const hash = window.location.hash.replace('#', '');
    if (hash === 'overlay') return 'overlay';
    if (hash === 'onboarding') return 'onboarding';
    if (hash === 'settings') return 'settings';
    return 'dashboard';
  };

  const [route, setRoute] = useState<string>(getInitialRoute);
  const [hasConsented, setHasConsented] = useState<boolean | null>(null);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(getInitialRoute());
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

  if (route === 'overlay') {
    return <PetOverlay />;
  }

  if (route === 'onboarding' || hasConsented === false) {
    return (
      <Onboarding
        onComplete={() => {
          setHasConsented(true);
          setRoute('dashboard');
        }}
      />
    );
  }

  if (route === 'settings') {
    return <SettingsView onClose={() => setRoute('dashboard')} />;
  }

  return <DashboardApp onOpenSettings={() => setRoute('settings')} />;
};
