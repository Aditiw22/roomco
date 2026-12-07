const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let n = 0;

function mkRes() {
  const res = { statusCode: 200, headers: {}, body: undefined };
  res.setHeader = (k, v) => {
    res.headers[String(k).toLowerCase()] = v;
    return res;
  };
  res.getHeader = (k) => res.headers[String(k).toLowerCase()];
  res.status = (c) => {
    res.statusCode = c;
    return res;
  };
  res.writeHead = (c) => {
    res.statusCode = c;
    return res;
  };
  res.json = (b) => {
    res.body = b;
    return res;
  };
  res.send = res.json;
  res.end = (b) => {
    if (b !== undefined) {
      res.body = b;
    }
    return res;
  };
  return res;
}

function mkReq(method, body, ip) {
  n += 1;
  const addr = ip || `192.168.${Math.floor(n / 250)}.${n % 250}`;
  return {
    method,
    body,
    url: '/api/x',
    query: {},
    headers: { 'content-type': 'application/json', 'x-forwarded-for': addr },
    socket: { remoteAddress: addr },
    connection: { remoteAddress: addr },
  };
}

async function load(file) {
  const m = await import(pathToFileURL(path.resolve(file)).href);
  const fn = [m.default, m.default && m.default.default, m.handler].find(
    (f) => typeof f === 'function'
  );
  assert.ok(fn, `${file} exports a handler`);
  return fn;
}

const env = {
  UPSTASH_REDIS_REST_URL: 'https://fake.example.com',
  UPSTASH_REDIS_REST_TOKEN: 'fake-token',
  AUTH_SECRET: 'test-secret-for-edge-paths',
};

async function withStubs(fn) {
  const saved = {};
  for (const k of Object.keys(env)) {
    saved[k] = process.env[k];
    process.env[k] = env[k];
  }
  const realFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => [{ result: [] }, { result: [] }, { result: [] }],
    text: async () => '[]',
  });
  try {
    await fn();
  } finally {
    global.fetch = realFetch;
    for (const k of Object.keys(env)) {
      if (saved[k] === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = saved[k];
      }
    }
  }
}

test('social rejects non-POST methods with 405 and an Allow header', async () => {
  const handler = await load('api/social.js');
  await withStubs(async () => {
    const res = mkRes();
    await handler(mkReq('GET'), res);
    assert.equal(res.statusCode, 405);
    assert.equal(res.getHeader('allow'), 'POST');
  });
});

test('social rejects an unparseable JSON string body without crashing', async () => {
  const handler = await load('api/social.js');
  await withStubs(async () => {
    const res = mkRes();
    await handler(mkReq('POST', '{not valid json'), res);
    assert.ok(res.statusCode >= 400 && res.statusCode < 500, `got ${res.statusCode}`);
  });
});

test('rooms rate-limits a client that floods the endpoint with 429', async () => {
  const handler = await load('api/rooms.js');
  await withStubs(async () => {
    let seen429 = false;
    for (let i = 0; i < 400 && !seen429; i += 1) {
      const res = mkRes();
      await handler(mkReq('POST', { code: 'ABCD', name: 'Room', xp: 1 }, '203.0.113.9'), res);
      if (res.statusCode === 429) {
        seen429 = true;
      }
    }
    assert.ok(seen429, 'expected a 429 after repeated requests');
  });
});
