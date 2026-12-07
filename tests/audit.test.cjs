const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const SKIP = new Set(['node_modules', '.git', 'package-lock.json']);
function walk(dir, out) {
  for (const name of fs.readdirSync(dir)) {
    if (SKIP.has(name)) {
      continue;
    }
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) {
      walk(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

test('index.html meets basic accessibility and SEO requirements', () => {
  const html = read('index.html');
  assert.match(html, /<html[^>]*\slang=/i);
  assert.match(html, /name="viewport"/i);
  assert.match(html, /<title>[^<]+<\/title>/i);
  assert.match(html, /name="description"/i);
  for (const img of html.match(/<img\b[^>]*>/gi) || []) {
    assert.match(img, /\salt=/i);
  }
});

test('vercel.json defines security headers', () => {
  const cfg = JSON.parse(read('vercel.json'));
  const keys = [];
  for (const h of cfg.headers || []) {
    for (const x of h.headers) {
      keys.push(x.key.toLowerCase());
    }
  }
  for (const k of [
    'content-security-policy',
    'x-content-type-options',
    'x-frame-options',
    'referrer-policy',
    'strict-transport-security',
  ]) {
    assert.ok(keys.includes(k), `missing header ${k}`);
  }
});

test('no API keys or tokens are committed', () => {
  const patterns = [/AIza[0-9A-Za-z_-]{35}/, /sk-[A-Za-z0-9]{32,}/, /ghp_[A-Za-z0-9]{36}/];
  for (const file of walk(root, [])) {
    if (/\.(png|jpe?g|gif|webp|ico|pdf|zip)$/i.test(file)) {
      continue;
    }
    const text = fs.readFileSync(file, 'utf8');
    for (const p of patterns) {
      assert.ok(!p.test(text), `possible secret in ${path.relative(root, file)}`);
    }
  }
});

test('environment hygiene', () => {
  assert.ok(fs.existsSync(path.join(root, '.env.example')), '.env.example missing');
  assert.match(read('.gitignore'), /^\.env$/m);
});

test('API handlers do not log environment variables', () => {
  const dir = path.join(root, 'api');
  if (!fs.existsSync(dir)) {
    return;
  }
  for (const file of walk(dir, [])) {
    assert.ok(
      !/console\.\w+\([^)]*process\.env/.test(fs.readFileSync(file, 'utf8')),
      `env logged in ${path.relative(root, file)}`
    );
  }
});
