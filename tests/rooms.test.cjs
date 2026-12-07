const test = require('node:test');
const assert = require('node:assert');
const handler = require('../api/rooms.js');

const mockRes = () => {
  const res = { statusCode: 0, body: undefined, headers: {} };
  res.status = (c) => {
    res.statusCode = c;
    return res;
  };
  res.json = (b) => {
    res.body = b;
    return res;
  };
  res.setHeader = (k, v) => {
    res.headers[k] = v;
  };
  res.end = () => res;
  return res;
};

let ipCounter = 0;
const KEY = 'a'.repeat(32);
const request = (method, body, headers = {}) => ({
  method,
  body: body && typeof body === 'object' ? { key: KEY, ...body } : body,
  headers: { 'x-forwarded-for': `10.0.0.${++ipCounter}`, ...headers },
});

// Minimal in-memory stand-in for the Upstash REST pipeline endpoint.
function installFakeRedis() {
  const strings = new Map();
  const sets = new Map();
  const calls = [];
  const original = globalThis.fetch;
  const run = ([cmd, ...args]) => {
    const set = (k) => sets.get(k) || sets.set(k, new Set()).get(k);
    switch (cmd) {
      case 'GET':
        return strings.get(args[0]) ?? null;
      case 'EXPIRE':
        return 1;
      case 'SET':
        if (args.includes('NX') && strings.has(args[0])) {
          return null;
        }
        strings.set(args[0], args[1]);
        return 'OK';
      case 'SADD':
        args.slice(1).forEach((m) => set(args[0]).add(m));
        return 1;
      case 'SMEMBERS':
        return [...set(args[0])];
      case 'MGET':
        return args.map((k) => (strings.has(k) ? strings.get(k) : null));
      case 'SREM':
        args.slice(1).forEach((m) => set(args[0]).delete(m));
        return 1;
      case 'SISMEMBER':
        return set(args[0]).has(args[1]) ? 1 : 0;
      case 'SCARD':
        return set(args[0]).size;
      default:
        throw new Error(`unsupported ${cmd}`);
    }
  };
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    const commands = JSON.parse(init.body);
    return { ok: true, status: 200, json: async () => commands.map((c) => ({ result: run(c) })) };
  };
  return { calls, strings, sets, restore: () => (globalThis.fetch = original) };
}

const withEnv = (fn) => async () => {
  process.env.UPSTASH_REDIS_REST_URL = 'https://fake.upstash.io';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'secret-token';
  try {
    await fn();
  } finally {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  }
};

test('without Redis credentials GET reports not configured', async () => {
  const res = mockRes();
  await handler(request('GET'), res);
  assert.strictEqual(res.statusCode, 200);
  assert.deepStrictEqual(res.body, { configured: false, rooms: [] });
});

test('without Redis credentials POST is a harmless no-op', async () => {
  const res = mockRes();
  await handler(request('POST', { id: 'a' }), res);
  assert.strictEqual(res.statusCode, 204);
});

test('other methods are rejected', async () => {
  const res = mockRes();
  await handler(request('DELETE'), res);
  assert.strictEqual(res.statusCode, 405);
});

test(
  'a posted room can be read back with its id and fields',
  withEnv(async () => {
    const fake = installFakeRedis();
    try {
      const post = mockRes();
      await handler(request('POST', { id: 'Room 7 / Block A', name: 'Seven', xp: 42 }), post);
      assert.strictEqual(post.statusCode, 200);

      const get = mockRes();
      await handler(request('GET'), get);
      assert.strictEqual(get.statusCode, 200);
      assert.strictEqual(get.body.configured, true);
      assert.strictEqual(get.body.rooms.length, 1);
      assert.strictEqual(get.body.rooms[0].id, 'Room 7 / Block A');
      assert.strictEqual(get.body.rooms[0].xp, 42);
      assert.match(get.headers['Cache-Control'], /s-maxage=10/);
      assert.ok(fake.calls.every((c) => c.init.headers.Authorization === 'Bearer secret-token'));
    } finally {
      fake.restore();
    }
  })
);

test(
  'updating the same room does not create a duplicate',
  withEnv(async () => {
    const fake = installFakeRedis();
    try {
      await handler(request('POST', { id: 'r1', xp: 1 }), mockRes());
      await handler(request('POST', { id: 'r1', xp: 2 }), mockRes());
      const get = mockRes();
      await handler(request('GET'), get);
      assert.strictEqual(get.body.rooms.length, 1);
      assert.strictEqual(get.body.rooms[0].xp, 2);
    } finally {
      fake.restore();
    }
  })
);

test(
  'rejects bodies without an id and oversized payloads',
  withEnv(async () => {
    const fake = installFakeRedis();
    try {
      const noId = mockRes();
      await handler(request('POST', { xp: 1 }), noId);
      assert.strictEqual(noId.statusCode, 400);

      const notObject = mockRes();
      await handler(request('POST', 'not json'), notObject);
      assert.strictEqual(notObject.statusCode, 400);

      const huge = mockRes();
      await handler(request('POST', { id: 'x' }, { 'content-length': '999999' }), huge);
      assert.strictEqual(huge.statusCode, 413);
    } finally {
      fake.restore();
    }
  })
);

test(
  'markup characters and prototype keys never reach storage',
  withEnv(async () => {
    const fake = installFakeRedis();
    try {
      const body = JSON.parse(
        '{"id":"r2","name":"<img src=x onerror=alert(1)>","__proto__":{"polluted":1}}'
      );
      await handler(request('POST', body), mockRes());
      const stored = [...fake.strings].find(([k]) => k.startsWith('rc:room:'))[1];
      assert.ok(!stored.includes('<'));
      assert.strictEqual({}.polluted, undefined);
    } finally {
      fake.restore();
    }
  })
);

test(
  'store outages surface as 502 instead of crashing',
  withEnv(async () => {
    const original = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
    try {
      const res = mockRes();
      await handler(request('GET'), res);
      assert.strictEqual(res.statusCode, 502);
    } finally {
      globalThis.fetch = original;
    }
  })
);

test(
  'another device cannot overwrite a room, and the key is never listed',
  withEnv(async () => {
    const fake = installFakeRedis();
    try {
      await handler(request('POST', { id: 'mine', xp: 5 }), mockRes());
      const attack = mockRes();
      await handler(request('POST', { id: 'mine', xp: 0, key: 'b'.repeat(32) }), attack);
      assert.strictEqual(attack.statusCode, 403);
      const get = mockRes();
      await handler(request('GET'), get);
      assert.strictEqual(get.body.rooms[0].xp, 5);
      assert.ok(!JSON.stringify(get.body).includes(KEY));
    } finally {
      fake.restore();
    }
  })
);
