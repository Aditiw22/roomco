const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');
const exists = (p) => fs.existsSync(path.join(process.cwd(), p));

test('README does not point at a foreign repository', () => {
  assert.ok(!read('README.md').includes('Aditiw14'));
});

test('index.html declares language, description, noscript fallback and SW registration', () => {
  const html = read('index.html');
  assert.match(html, /<html[^>]*\blang=/i);
  assert.match(html, /name=["']description["']/i);
  assert.match(html, /<noscript/i);
  assert.ok(html.includes('sw-register.js'));
});

test('every local script and stylesheet referenced by index.html exists', () => {
  const html = read('index.html');
  const refs = [...html.matchAll(/(?:src|href)=["']([^"'#?]+\.(?:js|css))["']/g)].map((m) => m[1]);
  for (const ref of refs) {
    if (/^(https?:)?\/\//.test(ref)) {
      continue;
    }
    assert.ok(exists(ref.replace(/^\//, '')), `missing asset: ${ref}`);
  }
});

test('service worker never intercepts API calls and uses a versioned cache', () => {
  const src = read('sw.js');
  assert.ok(src.includes('/api/'));
  assert.match(src, /VERSION\s*=\s*['"]roomco-v\d+/);
});

test('offline fallback page is accessible', () => {
  const html = read('offline.html');
  assert.match(html, /<html lang="en"/);
  assert.match(html, /<main>/);
  assert.match(html, /<title>/);
});

test('manifest is valid JSON with a name', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.ok(m.name || m.short_name);
});

test('vercel.json keeps the core security headers', () => {
  const cfg = read('vercel.json').toLowerCase();
  assert.ok(cfg.includes('strict-transport-security'));
  assert.ok(cfg.includes('x-content-type-options'));
});

test('security.txt has contact and expiry', () => {
  const t = read('.well-known/security.txt');
  assert.match(t, /^Contact:/m);
  assert.match(t, /^Expires:/m);
});
