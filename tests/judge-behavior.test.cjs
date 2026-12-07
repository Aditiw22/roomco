'use strict';
const test = require('node:test');
const assert = require('node:assert');
const judge = require('../api/judge.js');

let ipCounter = 0;

/**
 * Fake response that records status, headers and body.
 * @returns {Object} Response double.
 */
function mockRes() {
  const res = { statusCode: 200, headers: {}, body: undefined };
  res.setHeader = (k, v) => {
    res.headers[String(k).toLowerCase()] = v;
    return res;
  };
  res.getHeader = (k) => res.headers[String(k).toLowerCase()];
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body) => {
    res.body = body;
    return res;
  };
  res.send = res.json;
  res.end = () => res;
  return res;
}

/**
 * Fake request with a unique client IP so rate limits never interfere.
 * @param {string} method - HTTP method.
 * @param {*} [body] - Request body.
 * @returns {Object} Request double.
 */
function mockReq(method, body) {
  ipCounter += 1;
  const ip = `10.20.30.${ipCounter}`;
  return {
    method,
    body,
    headers: { 'x-forwarded-for': ip, 'content-type': 'application/json' },
    socket: { remoteAddress: ip },
  };
}

/**
 * Fake Gemini answer carrying the given text.
 * @param {string} text - Model text.
 * @returns {Object} Fetch response double.
 */
function geminiAnswer(text) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }),
  };
}

/**
 * Run a test body with a temporary API key and fetch.
 * @param {string|undefined} key - API key, or undefined for none.
 * @param {Function|null} fakeFetch - Replacement fetch.
 * @param {Function} run - Test body.
 */
async function withEnv(key, fakeFetch, run) {
  const prevKey = process.env.GEMINI_API_KEY;
  const prevFetch = globalThis.fetch;
  if (key === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = key;
  }
  if (fakeFetch) {
    globalThis.fetch = fakeFetch;
  }
  try {
    await run();
  } finally {
    if (prevKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = prevKey;
    }
    globalThis.fetch = prevFetch;
  }
}

/**
 * Call the handler with a POST body and return the response double.
 * @param {*} body - Request body.
 * @returns {Promise<Object>} Response double.
 */
async function postJudge(body) {
  const res = mockRes();
  await judge(mockReq('POST', body), res);
  return res;
}

test('GET reports whether the judge is configured', async () => {
  await withEnv('test-key', null, async () => {
    const res = mockRes();
    await judge(mockReq('GET'), res);
    assert.strictEqual(res.statusCode, 200);
    assert.deepStrictEqual(res.body, { configured: true });
    assert.strictEqual(res.getHeader('cache-control'), 'no-store');
  });
  await withEnv(undefined, null, async () => {
    const res = mockRes();
    await judge(mockReq('GET'), res);
    assert.deepStrictEqual(res.body, { configured: false });
  });
});

test('other methods get 405 with an Allow header', async () => {
  const res = mockRes();
  await judge(mockReq('PUT'), res);
  assert.strictEqual(res.statusCode, 405);
  assert.strictEqual(res.getHeader('allow'), 'GET, POST');
});

test('POST without an API key gets 503', async () => {
  await withEnv(undefined, null, async () => {
    const res = await postJudge({ type: 'room', sideA: 'who ate my maggi?' });
    assert.strictEqual(res.statusCode, 503);
  });
});

test('POST without a prompt gets 400', async () => {
  await withEnv('test-key', null, async () => {
    const res = await postJudge({});
    assert.strictEqual(res.statusCode, 400);
  });
});

test('POST with an unsupported image type gets 400', async () => {
  await withEnv('test-key', null, async () => {
    const res = await postJudge({ type: 'mess', dish: 'Dal', image: 'data:image/gif;base64,AAAA' });
    assert.strictEqual(res.statusCode, 400);
  });
});

test('a good answer is passed through and the key travels in a header', async () => {
  let seen;
  const fakeFetch = async (url, options) => {
    seen = { url: String(url), options };
    return geminiAnswer('{"verdict":"ok"}');
  };
  await withEnv('test-key', fakeFetch, async () => {
    const res = await postJudge({ type: 'room', sideA: 'who ate my maggi?' });
    assert.strictEqual(res.statusCode, 200);
    assert.deepStrictEqual(res.body, { verdict: 'ok' });
    assert.ok(!seen.url.includes('test-key'), 'key must not appear in the URL');
    assert.strictEqual(seen.options.headers['x-goog-api-key'], 'test-key');
  });
});

test('upstream 429 is reported as 429', async () => {
  await withEnv(
    'test-key',
    async () => ({ ok: false, status: 429 }),
    async () => {
      const res = await postJudge({ type: 'room', sideA: 'who ate my maggi?' });
      assert.strictEqual(res.statusCode, 429);
    }
  );
});

test('upstream failure is reported as 502', async () => {
  await withEnv(
    'test-key',
    async () => ({ ok: false, status: 500 }),
    async () => {
      const res = await postJudge({ type: 'room', sideA: 'who ate my maggi?' });
      assert.strictEqual(res.statusCode, 502);
    }
  );
});

test('an empty model answer is reported as 502', async () => {
  await withEnv(
    'test-key',
    async () => geminiAnswer('   '),
    async () => {
      const res = await postJudge({ type: 'room', sideA: 'who ate my maggi?' });
      assert.strictEqual(res.statusCode, 502);
    }
  );
});

test('a non-JSON model answer gives a generic 500 without details', async () => {
  const quiet = console.error;
  console.error = () => {};
  try {
    await withEnv(
      'test-key',
      async () => geminiAnswer('definitely not json'),
      async () => {
        const res = await postJudge({ type: 'room', sideA: 'who ate my maggi?' });
        assert.strictEqual(res.statusCode, 500);
        assert.deepStrictEqual(res.body, { error: 'Judge request failed' });
      }
    );
  } finally {
    console.error = quiet;
  }
});
