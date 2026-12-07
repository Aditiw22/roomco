const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');

test('legacy /api/fcourt is retired with HTTP 410', () => {
  const src = fs.readFileSync('api/fcourt.js', 'utf8');
  assert.match(src, /410/);
  assert.doesNotMatch(src, /pin|gemini|redis/i);
});

test('index.html loads the secure Friends Court only', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  assert.doesNotMatch(html, /10-friends-court-section/);
  assert.match(html, /09-friends-court/);
});
