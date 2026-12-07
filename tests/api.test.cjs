const test = require('node:test');
const assert = require('node:assert');
const { guard, _hits } = require('../api/_guard.cjs');

const mockRes = () => {
  const res = { statusCode: 0, body: undefined };
  res.status = (c) => {
    res.statusCode = c;
    return res;
  };
  res.json = (b) => {
    res.body = b;
    return res;
  };
  res.setHeader = () => res;
  res.end = () => res;
  return res;
};

test('guard lets normal requests through', () => {
  _hits.clear();
  const res = mockRes();
  assert.strictEqual(guard({ headers: { 'x-forwarded-for': '5.5.5.5' } }, res), true);
  assert.strictEqual(res.statusCode, 0);
});

test('guard answers 429 once the per-IP limit is exceeded', () => {
  _hits.clear();
  let last;
  for (let i = 0; i < 21; i++) {
    last = mockRes();
    guard({ headers: { 'x-forwarded-for': '7.7.7.7' } }, last);
  }
  assert.strictEqual(last.statusCode, 429);
});

test('guard answers 413 for oversized payloads', () => {
  _hits.clear();
  const res = mockRes();
  const ok = guard(
    { headers: { 'content-length': '999999999', 'x-forwarded-for': '6.6.6.6' } },
    res
  );
  assert.strictEqual(ok, false);
  assert.strictEqual(res.statusCode, 413);
});

test('judge endpoint rejects oversized POSTs before calling the model', async (t) => {
  let handler = null;
  try {
    const mod = require('../api/judge.js');
    handler = typeof mod === 'function' ? mod : mod && (mod.default || mod.handler);
  } catch (e) {
    handler = null;
  }
  if (typeof handler !== 'function') {
    return t.skip('handler is not loadable as CommonJS here');
  }
  _hits.clear();
  const res = mockRes();
  await handler(
    {
      method: 'POST',
      headers: { 'content-length': '999999999', 'x-forwarded-for': '9.9.9.9' },
      body: {},
    },
    res
  );
  assert.strictEqual(res.statusCode, 413);
});
