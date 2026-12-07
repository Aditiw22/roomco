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

function mkReq(body) {
  n += 1;
  const ip = `172.16.${Math.floor(n / 250)}.${n % 250}`;
  return {
    method: 'POST',
    body,
    url: '/api/judge',
    query: {},
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    socket: { remoteAddress: ip },
    connection: { remoteAddress: ip },
  };
}

async function load() {
  const m = await import(pathToFileURL(path.resolve('api/judge.js')).href);
  const fn = [m.default, m.handler].find((f) => typeof f === 'function');
  assert.ok(fn, 'api/judge.js exports a handler');
  return fn;
}

test('judge rejects malformed or non-object bodies with HTTP 400', async () => {
  const handler = await load();
  const realKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  try {
    for (const body of ['{bad json', '"just a string"', '[1,2,3]', null, 42]) {
      const res = mkRes();
      await handler(mkReq(body), res);
      assert.equal(res.statusCode, 400, `body ${JSON.stringify(body)}`);
    }
    const bad = mkRes();
    await handler(mkReq('{bad json'), bad);
    assert.match(JSON.stringify(bad.body), /Invalid JSON/);
  } finally {
    if (realKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = realKey;
    }
  }
});
