const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');

const headers = JSON.parse(fs.readFileSync('vercel.json', 'utf8')).headers[0].headers;
const get = (k) => (headers.find((h) => h.key === k) || {}).value || '';

test('Content-Security-Policy blocks inline scripts and plugins', () => {
  const csp = get('Content-Security-Policy');
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /frame-ancestors 'none'/);
});
test('transport and framing headers are set', () => {
  assert.ok(get('Strict-Transport-Security'));
  assert.strictEqual(get('X-Frame-Options'), 'DENY');
  assert.strictEqual(get('Cross-Origin-Opener-Policy'), 'same-origin');
});
