import React, { useEffect, useState } from 'react';
import { Navbar, WebRoute } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { FeaturesPage } from './pages/FeaturesPage';
import { HowItWorksPage } from './pages/HowItWorksPage';
import { ArchitecturePage } from './pages/ArchitecturePage';
import { AlternativesPage } from './pages/AlternativesPage';
import { ComparePage } from './pages/ComparePage';
import { FaqPage } from './pages/FaqPage';
import { ChangelogPage } from './pages/ChangelogPage';
import { DownloadPage } from './pages/DownloadPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { TermsPage } from './pages/TermsPage';
import { ENTITY_NAME, ROUTE_SEO, buildJsonLd, normalizeSiteUrl } from './data/seo';

export function parseRoute(pathname: string): WebRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/features') return '/features';
  if (clean === '/how-it-works') return '/how-it-works';
  if (clean === '/architecture') return '/architecture';
  if (clean === '/privacy') return '/privacy';
  if (clean === '/faq') return '/faq';
  if (clean === '/alternatives') return '/alternatives';
  if (clean === '/compare/activitywatch') return '/compare/activitywatch';
  if (clean === '/compare/rescuetime') return '/compare/rescuetime';
  if (clean === '/compare/manictime') return '/compare/manictime';
  if (clean === '/changelog') return '/changelog';
  if (clean === '/download') return '/download';
  if (clean === '/terms') return '/terms';
  return '/';
}

function upsertMeta(selector: string, attrs: Record<string, string>, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    Object.entries(attrs).forEach(([k, v]) => el!.setAttribute(k, v));
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

interface AppProps {
  initialRoute?: WebRoute;
  siteUrl?: string;
}

export const App: React.FC<AppProps> = ({ initialRoute, siteUrl }) => {
  const [route, setRoute] = useState<WebRoute>(() => {
    if (initialRoute) return initialRoute;
    if (typeof window !== 'undefined') return parseRoute(window.location.pathname);
    return '/';
  });

  useEffect(() => {
    const onPopState = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const seo = ROUTE_SEO[route];
    const origin =
      typeof window !== 'undefined' && window.location.origin.startsWith('http')
        ? window.location.origin
        : normalizeSiteUrl(siteUrl);
    const canonicalUrl = route === '/' ? `${origin}/` : `${origin}${route}`;
    const ogImage = `${origin}/assets/brand/blip-logo.png`;

    document.title = seo.title;
    upsertMeta('meta[name="description"]', { name: 'description' }, seo.description);
    upsertMeta('meta[property="og:type"]', { property: 'og:type' }, seo.ogType);
    upsertMeta('meta[property="og:site_name"]', { property: 'og:site_name' }, ENTITY_NAME);
    upsertMeta('meta[property="og:title"]', { property: 'og:title' }, seo.title);
    upsertMeta('meta[property="og:description"]', { property: 'og:description' }, seo.description);
    upsertMeta('meta[property="og:url"]', { property: 'og:url' }, canonicalUrl);
    upsertMeta('meta[property="og:image"]', { property: 'og:image' }, ogImage);
    upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card' }, 'summary_large_image');
    upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, seo.title);
    upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, seo.description);
    upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image' }, ogImage);

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;

    let ld = document.head.querySelector<HTMLScriptElement>('script#blip-jsonld');
    if (!ld) {
      ld = document.createElement('script');
      ld.id = 'blip-jsonld';
      ld.type = 'application/ld+json';
      document.head.appendChild(ld);
    }
    ld.textContent = JSON.stringify(buildJsonLd(route, origin));
  }, [route, siteUrl]);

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
        {route === '/features' && <FeaturesPage onNavigate={navigate} />}
        {route === '/architecture' && <ArchitecturePage onNavigate={navigate} />}
        {route === '/how-it-works' && <HowItWorksPage onNavigate={navigate} />}
        {route === '/privacy' && <PrivacyPage onNavigate={navigate} />}
        {route === '/faq' && <FaqPage onNavigate={navigate} />}
        {route === '/alternatives' && <AlternativesPage onNavigate={navigate} />}
        {route === '/compare/activitywatch' && <ComparePage slug="activitywatch" onNavigate={navigate} />}
        {route === '/compare/rescuetime' && <ComparePage slug="rescuetime" onNavigate={navigate} />}
        {route === '/compare/manictime' && <ComparePage slug="manictime" onNavigate={navigate} />}
        {route === '/changelog' && <ChangelogPage onNavigate={navigate} />}
        {route === '/download' && <DownloadPage onNavigate={navigate} />}
        {route === '/terms' && <TermsPage onNavigate={navigate} />}
      </div>
      <Footer onNavigate={navigate} />
    </div>
  );
};
