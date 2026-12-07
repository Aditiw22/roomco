const test = require('node:test');
const assert = require('node:assert');
const { sharedLimit } = require('../api/_ratelimit.cjs');

test('allows requests when Redis is not configured', async () => {
  assert.strictEqual(await sharedLimit('a', 1, 60), true);
});

test('blocks past the limit and fails open on outages', async () => {
  process.env.UPSTASH_REDIS_REST_URL = 'https://fake.upstash.io';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'token';
  const original = globalThis.fetch;
  let count = 0;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => [{ result: 'OK' }, { result: ++count }],
  });
  try {
    assert.strictEqual(await sharedLimit('a', 2, 60), true);
    assert.strictEqual(await sharedLimit('a', 2, 60), true);
    assert.strictEqual(await sharedLimit('a', 2, 60), false);
    globalThis.fetch = async () => ({ ok: false, status: 500 });
    assert.strictEqual(await sharedLimit('a', 2, 60), true);
  } finally {
    globalThis.fetch = original;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  }
});
