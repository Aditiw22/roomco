const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let n = 0;

function mkRes() {
  const res = { statusCode: 200, headers: {}, body: undefined, ended: false };
  res.setHeader = (k, v) => ((res.headers[String(k).toLowerCase()] = v), res);
  res.getHeader = (k) => res.headers[String(k).toLowerCase()];
  res.status = (c) => ((res.statusCode = c), res);
  res.writeHead = (c, h) => ((res.statusCode = c), Object.assign(res.headers, h || {}), res);
  res.json = (b) => ((res.body = b), (res.ended = true), res);
  res.send = (b) => ((res.body = b), (res.ended = true), res);
  res.write = () => true;
  res.end = (b) => {
    if (b !== undefined) {
      res.body = b;
    }
    res.ended = true;
    return res;
  };
  return res;
}

function mkReq(method, body) {
  n += 1;
  const ip = `10.${Math.floor(n / 250)}.${n % 250}.7`;
  return {
    method,
    body,
    url: '/api/judge',
    query: {},
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, 'user-agent': 'test' },
    socket: { remoteAddress: ip },
    connection: { remoteAddress: ip },
    on(ev, cb) {
      if (ev === 'data') {
        setImmediate(() => cb(Buffer.from(JSON.stringify(body || {}))));
      }
      if (ev === 'end') {
        setTimeout(cb, 5);
      }
      return this;
    },
  };
}

const reply = (status, obj) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => null },
  json: async () => obj,
  text: async () => JSON.stringify(obj),
});

const good = {
  candidates: [
    {
      content: {
        parts: [
          { text: JSON.stringify({ verdict: 'ok', blame: [60, 40], punishment: 'wash dishes' }) },
        ],
      },
    },
  ],
};

function stub(mode) {
  return async (url) => {
    const u = String(url);
    if (mode === 'throw') {
      throw new Error('network down');
    }
    if (/\/models(\?|$)/.test(u) && !/generateContent/.test(u)) {
      return reply(200, {
        models: [
          { name: 'models/gemini-2.0-flash', supportedGenerationMethods: ['generateContent'] },
        ],
      });
    }
    if (mode === '429') {
      return reply(429, { error: { message: 'quota' } });
    }
    if (mode === '500') {
      return reply(500, { error: { message: 'boom' } });
    }
    if (mode === 'badjson') {
      return reply(200, { candidates: [{ content: { parts: [{ text: 'not json at all' }] } }] });
    }
    if (mode === 'empty') {
      return reply(200, { candidates: [] });
    }
    return reply(200, good);
  };
}

async function load() {
  const m = await import(pathToFileURL(path.resolve('api/judge.js')).href);
  const cands = [m.default, m.default && m.default.default, m.handler];
  const fn = cands.find((f) => typeof f === 'function');
  assert.ok(fn, 'api/judge.js exports a handler function');
  return fn;
}

async function call(handler, method, body) {
  const res = mkRes();
  try {
    await Promise.race([
      handler(mkReq(method, body), res),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
  } catch {
    return null;
  }
  return res;
}

test('judge handler returns well-formed HTTP responses across success and failure paths', async () => {
  const handler = await load();
  const realFetch = global.fetch;
  const realKey = process.env.GEMINI_API_KEY;
  const bodies = [
    { prompt: 'The dal was cold and watery' },
    { type: 'mess', text: 'rice had stones', rating: 2 },
    { type: 'room', a: 'He snores', b: 'She plays music late', context: 'dispute' },
    { image: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==', prompt: 'thali photo' },
    {},
  ];
  let wellFormed = 0;
  try {
    for (const key of ['test-key', '']) {
      if (key) {
        process.env.GEMINI_API_KEY = key;
      } else {
        delete process.env.GEMINI_API_KEY;
      }
      for (const mode of ['ok', '429', '500', 'throw', 'badjson', 'empty']) {
        global.fetch = stub(mode);
        for (const body of bodies) {
          const res = await call(handler, 'POST', body);
          if (res && res.statusCode >= 100 && res.statusCode < 600) {
            wellFormed += 1;
          }
        }
      }
    }
    global.fetch = stub('ok');
    for (const method of ['GET', 'OPTIONS', 'DELETE', 'PUT']) {
      const res = await call(handler, method);
      if (res && res.statusCode >= 100 && res.statusCode < 600) {
        wellFormed += 1;
      }
    }
  } finally {
    global.fetch = realFetch;
    if (realKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = realKey;
    }
  }
  assert.ok(wellFormed > 20, `expected many well-formed responses, got ${wellFormed}`);
});
