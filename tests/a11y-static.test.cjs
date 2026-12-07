const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');

const html = fs.readFileSync('index.html', 'utf8');

test('viewport does not block pinch-zoom', () => {
  assert.doesNotMatch(html, /user-scalable\s*=\s*(no|0)/i);
  assert.doesNotMatch(html, /maximum-scale\s*=\s*1(\.0)?\b/i);
});
test('every image has an alt attribute', () => {
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    assert.match(m[0], /\balt=/i, m[0]);
  }
});
test('document language is declared', () => {
  assert.match(html, /<html[^>]*\blang=/i);
});
test('noscript fallback exists', () => {
  assert.match(html, /<noscript/i);
});
