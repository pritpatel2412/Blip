import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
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
  // Pin canonical/sitemap URLs strictly to production domain (never ephemeral Vercel preview URLs)
  const raw =
    process.env.SITE_URL ||
    process.env.VITE_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : '');
  return normalizeSiteUrl(raw);
}

function buildHeadTags(route, seo, siteUrl, jsonLd) {
  const canonical = route === '/' ? `${siteUrl}/` : `${siteUrl}${route}`;
  const ogImage = `${siteUrl}/assets/brand/blip-logo.png`;
  return [
    `<title>${escapeHtml(seo.title)}</title>`,
    `    <meta name="description" content="${escapeHtml(seo.description)}" />`,
    `    <link rel="canonical" href="${escapeHtml(canonical)}" />`,
    `    <meta property="og:type" content="${escapeHtml(seo.ogType)}" />`,
    `    <meta property="og:site_name" content="MeetBlip (Blip Desktop)" />`,
    `    <meta property="og:title" content="${escapeHtml(seo.title)}" />`,
    `    <meta property="og:description" content="${escapeHtml(seo.description)}" />`,
    `    <meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `    <meta property="og:image" content="${escapeHtml(ogImage)}" />`,
    `    <meta property="og:image:alt" content="MeetBlip (Blip Desktop) AI focus companion logo" />`,
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${escapeHtml(seo.title)}" />`,
    `    <meta name="twitter:description" content="${escapeHtml(seo.description)}" />`,
    `    <meta name="twitter:image" content="${escapeHtml(ogImage)}" />`,
    `    <script id="blip-jsonld" type="application/ld+json">${JSON.stringify(jsonLd)}</script>`
  ].join('\n');
}

function build404Html(template, siteUrl) {
  const head = [
    '<title>404 — Page Not Found | MeetBlip (Blip Desktop)</title>',
    '<meta name="description" content="The requested page could not be found on MeetBlip (Blip Desktop)." />',
    '<meta name="robots" content="noindex, nofollow" />'
  ].join('\n    ');

  const body = `<main style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:32px;background:#050507;color:#ffffff;font-family:Inter,-apple-system,sans-serif">
    <div style="max-width:520px;text-align:center">
      <p style="font-size:12px;letter-spacing:0.08em;color:#0099ff;margin-bottom:12px">HTTP 404</p>
      <h1 style="font-size:36px;font-weight:500;letter-spacing:-0.04em;margin-bottom:12px">Page not found.</h1>
      <p style="font-size:15px;color:#999999;line-height:1.6;margin-bottom:24px">The link may have moved. Explore MeetBlip (Blip Desktop) overview, architecture, alternatives, or download the Windows 11 app.</p>
      <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:12px">
        <a href="${escapeHtml(siteUrl)}/" style="background:#ffffff;color:#050507;padding:11px 20px;border-radius:100px;text-decoration:none;font-size:14px;font-weight:600">Overview</a>
        <a href="${escapeHtml(siteUrl)}/download" style="background:#111114;color:#ffffff;border:1px solid rgba(255,255,255,0.12);padding:11px 20px;border-radius:100px;text-decoration:none;font-size:14px">Download</a>
        <a href="${escapeHtml(siteUrl)}/faq" style="background:#111114;color:#ffffff;border:1px solid rgba(255,255,255,0.12);padding:11px 20px;border-radius:100px;text-decoration:none;font-size:14px">FAQ</a>
      </div>
    </div>
  </main>`;

  return template
    .replace(/<meta\s+name="robots"[^>]*>/i, '<meta name="robots" content="noindex, nofollow" />')
    .replace(/<!--SEO_HEAD-->[\s\S]*?<!--\/SEO_HEAD-->/, head)
    .replace('__SSR_ROUTE__', '/404')
    .replace('<!--SSR_APP-->', body);
}

async function main() {
  const templatePath = path.join(DIST_DIR, 'index.html');
  const template = fs.readFileSync(templatePath, 'utf8');
  const ssr = await import(pathToFileURL(SSR_ENTRY).href);
  const {
    renderRoute,
    ROUTE_SEO,
    BUILD_DATE,
    buildJsonLd,
    buildLlmsTxt,
    buildLlmsFullTxt,
    normalizeSiteUrl,
    COMPANIONS
  } = ssr;

  const siteUrl = resolveBuildSiteUrl(normalizeSiteUrl);
  const routes = Object.keys(ROUTE_SEO);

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

  // Real static 404.html (prevents Soft 404 indexing)
  fs.writeFileSync(path.join(DIST_DIR, '404.html'), build404Html(template, siteUrl), 'utf8');

  const lastmod = BUILD_DATE || new Date().toISOString().slice(0, 10);
  const imageTags = [
    `<image:image><image:loc>${escapeXml(`${siteUrl}/assets/brand/blip-logo.png`)}</image:loc><image:title>MeetBlip (Blip Desktop) Official Logo</image:title></image:image>`,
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
    <lastmod>${lastmod}</lastmod>
    <changefreq>${escapeXml(seo.changefreq)}</changefreq>
    <priority>${escapeXml(seo.priority)}</priority>${images ? `\n    ${images}` : ''}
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

  const robotsTxt = `# Traditional Search Indexing Crawlers
User-agent: Googlebot
Allow: /

User-agent: Bingbot
Allow: /

# AI Search, Verification & Generative Crawlers
User-agent: Google-Extended
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: GPTBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: Applebot-Extended
Allow: /

User-agent: *
Allow: /

Sitemap: ${siteUrl}/sitemap.xml
# Machine-readable product specification: ${siteUrl}/llms.txt
`;
  const llmsTxt = buildLlmsTxt(siteUrl);
  const llmsFullTxt = buildLlmsFullTxt(siteUrl);

  for (const dir of [DIST_DIR, PUBLIC_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'robots.txt'), robotsTxt, 'utf8');
    fs.writeFileSync(path.join(dir, 'llms.txt'), llmsTxt, 'utf8');
    fs.writeFileSync(path.join(dir, 'llms-full.txt'), llmsFullTxt, 'utf8');
  }

  fs.rmSync(SSR_DIR, { recursive: true, force: true });
  console.log(
    `[prerender] Built ${routes.length} routes + 404.html + sitemap.xml + robots.txt + llms.txt for ${siteUrl}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
