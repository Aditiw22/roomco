const test = require('node:test');
const assert = require('node:assert');
const { sanitizeDeep } = require('../api/_guard.cjs');

const jpeg = 'data:image/jpeg;base64,' + 'A'.repeat(500000);

test('strips markup characters and control codes but keeps newlines', () => {
  assert.strictEqual(sanitizeDeep({ a: '<b>hi</b>\nline2\u0007' }).a, 'bhi/b\nline2');
});
test('caps long text, arrays and non-finite numbers', () => {
  const out = sanitizeDeep({ t: 'z'.repeat(9000), list: Array(300).fill('x'), n: NaN });
  assert.strictEqual(out.t.length, 4000);
  assert.strictEqual(out.list.length, 200);
  assert.strictEqual(out.n, 0);
});
test('keeps image payloads intact but only a few per request', () => {
  const out = sanitizeDeep({ a: jpeg, b: jpeg, c: jpeg, d: jpeg });
  assert.strictEqual(out.a, jpeg);
  assert.strictEqual(out.c, jpeg);
  assert.strictEqual(out.d.length, 4000);
});
test('keeps long raw base64 image strings', () => {
  const raw = 'QUJD'.repeat(50000);
  assert.strictEqual(sanitizeDeep({ image: raw }).image, raw);
});
test('drops prototype-pollution keys', () => {
  const out = sanitizeDeep(JSON.parse('{"__proto__":{"polluted":1},"constructor":"x","ok":true}'));
  assert.strictEqual({}.polluted, undefined);
  assert.deepStrictEqual(Object.keys(out), ['ok']);
});
test('limits nesting depth', () => {
  const deep = {};
  let cur = deep;
  for (let i = 0; i < 20; i++) {
    cur.n = {};
    cur = cur.n;
  }
  assert.ok(JSON.stringify(sanitizeDeep(deep)).includes('null'));
});
