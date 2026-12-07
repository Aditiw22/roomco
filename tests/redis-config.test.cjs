const test = require('node:test');
const assert = require('node:assert');
const { config } = require('../api/_redis.cjs');

const NAMES = [
  'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN',
  'KV_REST_API_URL',
  'KV_REST_API_TOKEN',
  'STORAGE_KV_REST_API_URL',
  'STORAGE_KV_REST_API_TOKEN',
  'KV_REST_API_READ_ONLY_TOKEN',
];

function withEnv(values, fn) {
  const saved = {};
  NAMES.forEach((n) => {
    saved[n] = process.env[n];
    delete process.env[n];
  });
  Object.assign(process.env, values);
  try {
    fn();
  } finally {
    NAMES.forEach((n) => {
      if (saved[n] === undefined) {
        delete process.env[n];
      } else {
        process.env[n] = saved[n];
      }
    });
  }
}

test('no credentials means not configured', () => {
  withEnv({}, () => assert.strictEqual(config(), null));
});

test('Upstash names are preferred', () => {
  withEnv(
    {
      UPSTASH_REDIS_REST_URL: 'https://a.upstash.io/',
      UPSTASH_REDIS_REST_TOKEN: 't1',
      KV_REST_API_URL: 'https://b',
      KV_REST_API_TOKEN: 't2',
    },
    () => assert.deepStrictEqual(config(), { url: 'https://a.upstash.io', token: 't1' })
  );
});

test('Vercel KV names work', () => {
  withEnv({ KV_REST_API_URL: 'https://b.upstash.io', KV_REST_API_TOKEN: 't2' }, () =>
    assert.deepStrictEqual(config(), { url: 'https://b.upstash.io', token: 't2' })
  );
});

test('prefixed names from a custom integration prefix work', () => {
  withEnv(
    { STORAGE_KV_REST_API_URL: 'https://c.upstash.io', STORAGE_KV_REST_API_TOKEN: 't3' },
    () => assert.deepStrictEqual(config(), { url: 'https://c.upstash.io', token: 't3' })
  );
});

test('the read-only token is never used for writes', () => {
  withEnv(
    { KV_REST_API_URL: 'https://d.upstash.io', KV_REST_API_READ_ONLY_TOKEN: 'readonly' },
    () => assert.strictEqual(config(), null)
  );
});
