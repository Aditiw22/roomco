const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');

const src = fs.readFileSync('api/judge.js', 'utf8');

test('judge endpoint uses the request guard', () => {
  assert.match(src, /_guard\.cjs/);
  assert.match(src, /guard\(req, res/);
});
test('guard runs before the upstream Gemini call', () => {
  assert.ok(src.indexOf('guard(req, res') < src.indexOf('fetch('));
});
test('API key comes from environment, not source', () => {
  assert.match(src, /process\.env\.GEMINI_API_KEY/);
  assert.doesNotMatch(src, /AIza[0-9A-Za-z_-]{20,}/);
});
test('upstream errors are handled', () => {
  assert.match(src, /429/);
  assert.match(src, /502/);
});
