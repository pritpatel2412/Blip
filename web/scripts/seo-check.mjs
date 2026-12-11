// Automated SEO, AEO, GEO, Schema & Sitemap Verification Suite for built web/dist outputs.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const SITE_URL = 'https://meetblip.vercel.app';
const ROUTES = [
  '/',
  '/features',
  '/architecture',
  '/how-it-works',
  '/privacy',
  '/faq',
  '/alternatives',
  '/compare/activitywatch',
  '/compare/rescuetime',
  '/compare/manictime',
  '/changelog',
  '/download',
  '/terms'
];

const titles = new Set();
const descriptions = new Set();

for (const route of ROUTES) {
  const htmlPath = route === '/' ? path.join(DIST_DIR, 'index.html') : path.join(DIST_DIR, route.slice(1), 'index.html');
  assert.ok(fs.existsSync(htmlPath), `Missing prerendered HTML for ${route}: ${htmlPath}`);
  const html = fs.readFileSync(htmlPath, 'utf8');

  const expectedCanon = route === '/' ? `${SITE_URL}/` : `${SITE_URL}${route}`;
  assert.ok(html.includes(`<link rel="canonical" href="${expectedCanon}" />`), `Canonical mismatch on ${route}`);
  assert.ok(!html.includes('blip-desktop.vercel.app'), `Stale blip-desktop domain leaked in ${route}`);
  assert.ok(!/noindex|noai|noimageai/i.test(html), `Public route ${route} must not contain noindex/noai/noimageai`);
  assert.ok(html.includes('MeetBlip (Blip Desktop)'), `Standardized entity name missing on ${route}`);
  assert.ok(html.includes('<h1') && html.includes('</h1>'), `Missing SSR H1 content on ${route}`);

  const titleMatch = html.match(/<title>([^<]+)<\/title>/);
  assert.ok(titleMatch, `Missing <title> on ${route}`);
  assert.ok(!titles.has(titleMatch[1]), `Duplicate <title> on ${route}: ${titleMatch[1]}`);
  titles.add(titleMatch[1]);

  const descMatch = html.match(/<meta name="description" content="([^"]+)"/);
  assert.ok(descMatch, `Missing meta description on ${route}`);
  assert.ok(!descriptions.has(descMatch[1]), `Duplicate description on ${route}`);
  descriptions.add(descMatch[1]);

  const ldMatch = html.match(/<script id="blip-jsonld" type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ldMatch, `Missing JSON-LD on ${route}`);
  const jsonLd = JSON.parse(ldMatch[1]);
  assert.equal(jsonLd['@context'], 'https://schema.org');
  assert.ok(Array.isArray(jsonLd['@graph']) && jsonLd['@graph'].length >= 4, `Incomplete JSON-LD graph on ${route}`);

  if (route === '/') {
    const appNode = jsonLd['@graph'].find((n) => n['@type'] === 'SoftwareApplication');
    assert.ok(appNode, 'Missing SoftwareApplication JSON-LD on /');
    assert.equal(appNode.name, 'MeetBlip (Blip Desktop)');
    assert.ok(Array.isArray(appNode.alternateName) && appNode.alternateName.includes('Blip Desktop'));
    assert.equal(appNode.codeRepository, 'https://github.com/pritpatel2412/Blip');
    assert.equal(appNode.isAccessibleForFree, true);
    const faqNode = jsonLd['@graph'].find((n) => n['@type'] === 'FAQPage');
    assert.ok(faqNode && faqNode.mainEntity.length === 7, 'Homepage FAQPage schema must match the 7 visible FAQs on /');
  } else {
    const crumbs = jsonLd['@graph'].find((n) => n['@type'] === 'BreadcrumbList');
    assert.ok(crumbs && crumbs.itemListElement.length >= 2, `Missing BreadcrumbList on ${route}`);
    if (route === '/faq') {
      const faqNode = jsonLd['@graph'].find((n) => n['@type'] === 'FAQPage');
      assert.ok(faqNode && faqNode.mainEntity.length === 12, 'FAQPage schema must contain all 12 Q&As on /faq');
    } else {
      const faqNode = jsonLd['@graph'].find((n) => n['@type'] === 'FAQPage');
      assert.ok(!faqNode, `Unexpected FAQPage schema on ${route}`);
    }
  }
}

// Verify 404.html has noindex
const html404 = fs.readFileSync(path.join(DIST_DIR, '404.html'), 'utf8');
assert.ok(html404.includes('noindex, nofollow'), '404.html must include noindex, nofollow');

// Verify sitemap.xml includes all 12 routes + changefreq + lastmod
const sitemap = fs.readFileSync(path.join(DIST_DIR, 'sitemap.xml'), 'utf8');
for (const route of ROUTES) {
  const loc = route === '/' ? `${SITE_URL}/` : `${SITE_URL}${route}`;
  assert.ok(sitemap.includes(`<loc>${loc}</loc>`), `Sitemap missing ${loc}`);
}
assert.ok(sitemap.includes('<changefreq>'), 'Sitemap missing <changefreq>');
assert.ok(sitemap.includes('<lastmod>'), 'Sitemap missing <lastmod>');
assert.ok(!sitemap.includes('404'), 'Sitemap must not include 404 URL');

// Verify robots.txt explicitly allows all required bots in both public/ and dist/
const REQUIRED_BOTS = [
  'Googlebot',
  'Bingbot',
  'Google-Extended',
  'OAI-SearchBot',
  'GPTBot',
  'PerplexityBot',
  'ClaudeBot',
  'Applebot-Extended'
];
for (const baseDir of [DIST_DIR, PUBLIC_DIR]) {
  const robots = fs.readFileSync(path.join(baseDir, 'robots.txt'), 'utf8');
  assert.ok(robots.includes(`Sitemap: ${SITE_URL}/sitemap.xml`), `robots.txt missing Sitemap URL in ${baseDir}`);
  assert.ok(!/Disallow:\s*\//i.test(robots), `robots.txt must not Disallow / in ${baseDir}`);
  for (const bot of REQUIRED_BOTS) {
    assert.ok(robots.includes(bot), `robots.txt missing ${bot} in ${baseDir}`);
  }

  const llms = fs.readFileSync(path.join(baseDir, 'llms.txt'), 'utf8');
  const llmsFull = fs.readFileSync(path.join(baseDir, 'llms-full.txt'), 'utf8');
  assert.ok(llms.startsWith('# MeetBlip (Blip Desktop)'));
  assert.ok(llms.includes('blip.net') && llms.includes('blip.ai') && llms.includes('blipai.app'));
  assert.ok(llms.includes('/compare/activitywatch') && llms.includes('/architecture'));
  assert.ok(llmsFull.includes(SITE_URL) && llmsFull.includes('Windows.Media.Ocr'));
  // Ensure zero v2 features leak into v1 site metadata
  assert.ok(!/combo-dex|weekly-boss|sugar meter|pantry cap/i.test(llmsFull), 'v2 terms must not appear in v1 llms-full.txt');
  assert.ok(!/v1\.0\.7|blip learns|teach-me/i.test(llmsFull), 'Unreleased v1.0.7 details must not appear in public llms-full.txt');
}

const changelogHtml = fs.readFileSync(path.join(DIST_DIR, 'changelog', 'index.html'), 'utf8');
assert.ok(changelogHtml.includes('v1.0.6') && changelogHtml.includes('v1.0.0'), 'Changelog must list v1.0.0 through v1.0.6');
assert.ok(changelogHtml.includes('FUTURE TRACK'), 'Changelog must render sealed future track cards');
assert.ok(!/v1\.0\.7|blip learns|combo-dex|weekly-boss|sugar meter/i.test(changelogHtml), 'Changelog HTML must never leak unreleased roadmap features');

console.log(`PASS: Verified ${ROUTES.length} routes, MeetBlip (Blip Desktop) entity metadata, JSON-LD schemas, sitemap, robots.txt (${REQUIRED_BOTS.length} bots), and llms.txt/llms-full.txt.`);
