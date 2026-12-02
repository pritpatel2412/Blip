import React from 'react';
import { renderToString } from 'react-dom/server';
import { App } from './App';
import type { WebRoute } from './components/Navbar';
export {
  ROUTE_SEO,
  buildJsonLd,
  buildLlmsTxt,
  buildLlmsFullTxt,
  normalizeSiteUrl
} from './data/seo';
export { COMPANIONS } from './data/companions';

export function renderRoute(route: WebRoute, siteUrl: string): string {
  return renderToString(
    <React.StrictMode>
      <App initialRoute={route} siteUrl={siteUrl} />
    </React.StrictMode>
  );
}
