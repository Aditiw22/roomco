const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync('index.html', 'utf8');

function walk(dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}

test('index.html has title, viewport, lang', () => {
  assert.match(html, /<title>/i);
  assert.match(html, /name=["']?viewport/i);
  assert.match(html, /<html[^>]*lang=/i);
});
test('accessibility assets are linked', () => {
  assert.match(html, /a11y\.css/);
  assert.match(html, /a11y\.js/);
});
test('vercel.json is valid and has security headers', () => {
  const v = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
  const keys = v.headers[0].headers.map((h) => h.key);
  assert.ok(keys.includes('X-Content-Type-Options'));
  assert.ok(keys.includes('Strict-Transport-Security'));
});
test('no hardcoded API keys in source', () => {
  const files = ['index.html', ...walk('api'), ...walk('js'), ...walk('lib')].filter((f) =>
    /\.(js|cjs|mjs|html)$/.test(f)
  );
  for (const f of files) {
    assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /AIza[0-9A-Za-z_-]{30,}/, f);
  }
});
test('api folder has handlers', () => {
  assert.ok(walk('api').length > 0);
});
test('a11y.js parses', () => {
  new Function(fs.readFileSync('assets/js/a11y.js', 'utf8'));
});
