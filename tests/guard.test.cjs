const test = require('node:test');
const assert = require('node:assert');
const { sanitize, rateLimit, _hits } = require('../api/_guard.cjs');

test('sanitize strips tags and control chars', () => {
  assert.strictEqual(sanitize('<b>hi</b>\u0007'), 'bhi/b');
});
test('sanitize truncates', () => {
  assert.strictEqual(sanitize('a'.repeat(5000), 100).length, 100);
});
test('sanitize rejects non-strings', () => {
  assert.strictEqual(sanitize(null), '');
  assert.strictEqual(sanitize(42), '');
});
test('rateLimit blocks after limit', () => {
  _hits.clear();
  for (let i = 0; i < 3; i++) {
    assert.ok(rateLimit('1.1.1.1', 3, 1000, 0));
  }
  assert.ok(!rateLimit('1.1.1.1', 3, 1000, 0));
});
test('rateLimit resets after window', () => {
  _hits.clear();
  for (let i = 0; i < 4; i++) {
    rateLimit('2.2.2.2', 3, 1000, 0);
  }
  assert.ok(rateLimit('2.2.2.2', 3, 1000, 5000));
});
