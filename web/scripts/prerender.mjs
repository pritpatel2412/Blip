import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const SSR_DIR = path.join(ROOT_DIR, 'dist-ssr');
const SSR_ENTRY = path.join(SSR_DIR, 'entry-server.js');

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeXml(str) {
  return escapeHtml(str).replace(/'/g, '&apos;');
}

function resolveBuildSiteUrl(normalizeSiteUrl) {
  const raw =
    process.env.SITE_URL ||
    process.env.VITE_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : '') ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '');
  return normalizeSiteUrl(raw);
}

function buildHeadTags(route, seo, siteUrl, jsonLd) {
  const canonical = route === '/' ? `${siteUrl}/` : `${siteUrl}${route}`;
  const ogImage = `${siteUrl}/assets/brand/blip-logo.png`;
  return [
    `<title>${escapeHtml(seo.title)}</title>`,
    `    <meta name="description" content="${escapeHtml(seo.description)}" />`,
    `    <meta name="keywords" content="${escapeHtml(seo.keywords)}" />`,
    `    <link rel="canonical" href="${escapeHtml(canonical)}" />`,
    `    <meta property="og:type" content="${escapeHtml(seo.ogType)}" />`,
    `    <meta property="og:site_name" content="Blip" />`,
    `    <meta property="og:title" content="${escapeHtml(seo.title)}" />`,
    `    <meta property="og:description" content="${escapeHtml(seo.description)}" />`,
    `    <meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `    <meta property="og:image" content="${escapeHtml(ogImage)}" />`,
    `    <meta property="og:image:alt" content="Blip desktop AI focus companion logo" />`,
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${escapeHtml(seo.title)}" />`,
    `    <meta name="twitter:description" content="${escapeHtml(seo.description)}" />`,
    `    <meta name="twitter:image" content="${escapeHtml(ogImage)}" />`,
    `    <script id="blip-jsonld" type="application/ld+json">${JSON.stringify(jsonLd)}</script>`
  ].join('\n');
}

async function main() {
  const templatePath = path.join(DIST_DIR, 'index.html');
  const template = fs.readFileSync(templatePath, 'utf8');
  const ssr = await import(pathToFileURL(SSR_ENTRY).href);
  const {
    renderRoute,
    ROUTE_SEO,
    buildJsonLd,
    buildLlmsTxt,
    buildLlmsFullTxt,
    normalizeSiteUrl,
    COMPANIONS
  } = ssr;

  const siteUrl = resolveBuildSiteUrl(normalizeSiteUrl);
  const routes = ['/', '/download', '/privacy', '/terms'];

  for (const route of routes) {
    const seo = ROUTE_SEO[route];
    const jsonLd = buildJsonLd(route, siteUrl);
    const appHtml = renderRoute(route, siteUrl);
    const headTags = buildHeadTags(route, seo, siteUrl, jsonLd);

    const html = template
      .replace(/<!--SEO_HEAD-->[\s\S]*?<!--\/SEO_HEAD-->/, headTags)
      .replace('__SSR_ROUTE__', route)
      .replace('<!--SSR_APP-->', appHtml);

    const outPath =
      route === '/'
        ? templatePath
        : path.join(DIST_DIR, route.slice(1), 'index.html');
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, html, 'utf8');
  }

  const today = '2026-12-02';
  const imageTags = [
    `<image:image><image:loc>${escapeXml(`${siteUrl}/assets/brand/blip-logo.png`)}</image:loc><image:title>Blip Official Logo</image:title></image:image>`,
    ...COMPANIONS.map(
      (c) =>
        `<image:image><image:loc>${escapeXml(`${siteUrl}/assets/pets/${c.id}/idle.png`)}</image:loc><image:title>${escapeXml(c.title)}</image:title></image:image>`
    )
  ].join('');

  const urlEntries = routes
    .map((route) => {
      const seo = ROUTE_SEO[route];
      const loc = route === '/' ? `${siteUrl}/` : `${siteUrl}${route}`;
      const images = route === '/' ? imageTags : '';
      return `  <url>
    <loc>${escapeXml(loc)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${seo.changefreq}</changefreq>
    <priority>${seo.priority}</priority>${images ? `\n    ${images}` : ''}
  </url>`;
    })
    .join('\n');

  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urlEntries}
</urlset>
`;
  fs.writeFileSync(path.join(DIST_DIR, 'sitemap.xml'), sitemapXml, 'utf8');

  const robotsTxt = `# Search & AI Answer Engine Crawlers Welcome
User-agent: *
Allow: /

User-agent: Googlebot
Allow: /

User-agent: Bingbot
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: GPTBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: ClaudeBot
Allow: /

Sitemap: ${siteUrl}/sitemap.xml
# LLMs Context: ${siteUrl}/llms.txt
`;
  fs.writeFileSync(path.join(DIST_DIR, 'robots.txt'), robotsTxt, 'utf8');
  fs.writeFileSync(path.join(DIST_DIR, 'llms.txt'), buildLlmsTxt(siteUrl), 'utf8');
  fs.writeFileSync(path.join(DIST_DIR, 'llms-full.txt'), buildLlmsFullTxt(siteUrl), 'utf8');

  fs.rmSync(SSR_DIR, { recursive: true, force: true });
  console.log(`[prerender] Built ${routes.length} routes + sitemap.xml + robots.txt + llms.txt for ${siteUrl}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
