import React, { useEffect, useState } from 'react';
import { Navbar, WebRoute } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { DownloadPage } from './pages/DownloadPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { TermsPage } from './pages/TermsPage';

function parseRoute(pathname: string): WebRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/download') return '/download';
  if (clean === '/privacy') return '/privacy';
  if (clean === '/terms') return '/terms';
  return '/';
}

export const App: React.FC = () => {
  const [route, setRoute] = useState<WebRoute>(() => parseRoute(window.location.pathname));

  useEffect(() => {
    const onPopState = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (next: WebRoute) => {
    if (next !== route) {
      window.history.pushState({}, '', next);
      setRoute(next);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--canvas)' }}>
      <Navbar currentRoute={route} onNavigate={navigate} />
      <div style={{ flex: 1 }}>
        {route === '/' && <HomePage onNavigate={navigate} />}
        {route === '/download' && <DownloadPage onNavigate={navigate} />}
        {route === '/privacy' && <PrivacyPage />}
        {route === '/terms' && <TermsPage onNavigate={navigate} />}
      </div>
      <Footer onNavigate={navigate} />
    </div>
  );
};
