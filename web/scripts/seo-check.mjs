// Automated SEO, AEO, Schema & Sitemap Verification Suite for built web/dist outputs.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const SITE_URL = 'https://meetblip.vercel.app';
const ROUTES = ['/', '/features', '/how-it-works', '/alternatives', '/faq', '/download', '/privacy', '/terms'];

const titles = new Set();
const descriptions = new Set();

for (const route of ROUTES) {
  const htmlPath = route === '/' ? path.join(DIST_DIR, 'index.html') : path.join(DIST_DIR, route.slice(1), 'index.html');
  assert.ok(fs.existsSync(htmlPath), `Missing prerendered HTML for ${route}: ${htmlPath}`);
  const html = fs.readFileSync(htmlPath, 'utf8');

  const expectedCanon = route === '/' ? `${SITE_URL}/` : `${SITE_URL}${route}`;
  assert.ok(html.includes(`<link rel="canonical" href="${expectedCanon}" />`), `Canonical mismatch on ${route}`);
  assert.ok(!html.includes('blip-desktop.vercel.app'), `Stale blip-desktop domain leaked in ${route}`);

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
  assert.ok(Array.isArray(jsonLd['@graph']) && jsonLd['@graph'].length >= 3, `Incomplete JSON-LD graph on ${route}`);

  if (route === '/faq') {
    const faqNode = jsonLd['@graph'].find((n) => n['@type'] === 'FAQPage');
    assert.ok(faqNode && faqNode.mainEntity.length === 12, 'FAQPage schema must contain all 12 Q&As on /faq');
  } else {
    const faqNode = jsonLd['@graph'].find((n) => n['@type'] === 'FAQPage');
    assert.ok(!faqNode, `FAQPage schema should only live cleanly on /faq (found on ${route})`);
  }
}

// Verify 404.html has noindex
const html404 = fs.readFileSync(path.join(DIST_DIR, '404.html'), 'utf8');
assert.ok(html404.includes('noindex, nofollow'), '404.html must include noindex, nofollow');

// Verify sitemap.xml + robots.txt + llms.txt + llms-full.txt
const sitemap = fs.readFileSync(path.join(DIST_DIR, 'sitemap.xml'), 'utf8');
for (const route of ROUTES) {
  const loc = route === '/' ? `${SITE_URL}/` : `${SITE_URL}${route}`;
  assert.ok(sitemap.includes(`<loc>${loc}</loc>`), `Sitemap missing ${loc}`);
}
assert.ok(!sitemap.includes('404'), 'Sitemap must not include 404 URL');

const robots = fs.readFileSync(path.join(DIST_DIR, 'robots.txt'), 'utf8');
assert.ok(robots.includes(`Sitemap: ${SITE_URL}/sitemap.xml`), 'robots.txt missing production Sitemap URL');
assert.ok(robots.includes('Googlebot') && robots.includes('Bingbot') && robots.includes('OAI-SearchBot'));

const llms = fs.readFileSync(path.join(DIST_DIR, 'llms.txt'), 'utf8');
const llmsFull = fs.readFileSync(path.join(DIST_DIR, 'llms-full.txt'), 'utf8');
assert.ok(llms.includes(SITE_URL) && llmsFull.includes('Windows.Media.Ocr'));

console.log(`PASS: Verified ${ROUTES.length} routes, unique metadata, JSON-LD, 404 noindex, sitemap.xml, robots.txt, and llms.txt.`);
