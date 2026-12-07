const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');

const html = fs.readFileSync('index.html', 'utf8');

test('page declares description and social metadata', () => {
  assert.match(html, /<meta[^>]*name=["']?description/i);
  assert.match(html, /property=["']og:title/i);
  assert.match(html, /name=["']twitter:card/i);
});
test('favicon is declared', () => {
  assert.match(html, /rel=["']?(shortcut )?icon/i);
});
test('robots.txt and security.txt are published', () => {
  assert.ok(fs.existsSync('robots.txt'));
  assert.ok(fs.existsSync('.well-known/security.txt'));
});
