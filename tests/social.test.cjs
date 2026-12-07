const test = require('node:test');
const assert = require('node:assert');
const handler = require('../api/social.js');
const { _hits } = require('../api/_guard.cjs');

/* ---------- helpers: in-memory Redis and Gemini fakes ---------- */

function createWorld({ gemini } = {}) {
  _hits.clear(); // each test starts with fresh rate-limit counters
  const strings = new Map();
  const sets = new Map();
  const zsets = new Map();
  const counts = { redis: 0, gemini: 0 };
  const original = globalThis.fetch;
  const setOf = (k) => sets.get(k) || sets.set(k, new Set()).get(k);
  const zOf = (k) => zsets.get(k) || zsets.set(k, new Map()).get(k);

  const run = ([cmd, ...a]) => {
    switch (cmd) {
      case 'GET':
        return strings.has(a[0]) ? strings.get(a[0]) : null;
      case 'SET': {
        if (a.includes('NX') && strings.has(a[0])) {
          return null;
        }
        strings.set(a[0], a[1]);
        return 'OK';
      }
      case 'DEL':
        strings.delete(a[0]);
        return 1;
      case 'EXPIRE':
        return 1;
      case 'INCR': {
        const n = Number(strings.get(a[0]) || 0) + 1;
        strings.set(a[0], String(n));
        return n;
      }
      case 'SADD':
        a.slice(1).forEach((m) => setOf(a[0]).add(m));
        return 1;
      case 'SREM':
        a.slice(1).forEach((m) => setOf(a[0]).delete(m));
        return 1;
      case 'SMEMBERS':
        return [...setOf(a[0])];
      case 'SISMEMBER':
        return setOf(a[0]).has(a[1]) ? 1 : 0;
      case 'SCARD':
        return setOf(a[0]).size;
      case 'MGET':
        return a.map((k) => (strings.has(k) ? strings.get(k) : null));
      case 'ZADD':
        zOf(a[0]).set(a[2], Number(a[1]));
        return 1;
      case 'ZREM':
        a.slice(1).forEach((m) => zOf(a[0]).delete(m));
        return 1;
      case 'ZREVRANGE':
        return [...zOf(a[0]).entries()]
          .sort((x, y) => y[1] - x[1])
          .map((e) => e[0])
          .slice(Number(a[1]), Number(a[2]) + 1);
      default:
        throw new Error(`unsupported command ${cmd}`);
    }
  };

  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith('https://fake.upstash.io')) {
      counts.redis++;
      return {
        ok: true,
        status: 200,
        json: async () => JSON.parse(init.body).map((c) => ({ result: run(c) })),
      };
    }
    if (String(url).includes('generativelanguage.googleapis.com')) {
      counts.gemini++;
      return gemini ? gemini(url, init) : { ok: false, status: 500, json: async () => ({}) };
    }
    throw new Error(`unexpected fetch ${url}`);
  };

  process.env.UPSTASH_REDIS_REST_URL = 'https://fake.upstash.io';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
  return {
    strings,
    counts,
    restore() {
      globalThis.fetch = original;
      delete process.env.UPSTASH_REDIS_REST_URL;
      delete process.env.UPSTASH_REDIS_REST_TOKEN;
      delete process.env.GEMINI_API_KEY;
    },
  };
}

let nextIp = 0;
function client(name) {
  const ip = `20.0.0.${++nextIp}`;
  let token = '';
  const call = async (action, body = {}, overrideToken) => {
    const res = { code: 0, body: null, headers: {} };
    res.status = (c) => ((res.code = c), res);
    res.json = (b) => ((res.body = b), res);
    res.setHeader = (k, v) => (res.headers[k] = v);
    res.end = () => res;
    const t = overrideToken === undefined ? token : overrideToken;
    await handler(
      {
        method: 'POST',
        body: { action, ...body },
        headers: { 'x-forwarded-for': ip, ...(t ? { authorization: `Bearer ${t}` } : {}) },
      },
      res
    );
    return { status: res.code, ...res.body };
  };
  const api = {
    name,
    call,
    async signUp(passcode = 'passcode1') {
      const r = await call('register', { username: name, passcode });
      assert.strictEqual(r.status, 200, JSON.stringify(r));
      token = r.token;
      return r;
    },
    get token() {
      return token;
    },
  };
  return api;
}

async function makeFriends(a, b) {
  await a.call('friend_request', { to: b.name });
  const r = await b.call('friend_accept', { from: a.name });
  assert.strictEqual(r.status, 200);
}

const geminiAnswer = (obj) => async () => ({
  ok: true,
  status: 200,
  json: async () => ({
    candidates: [
      { content: { parts: [{ text: typeof obj === 'string' ? obj : JSON.stringify(obj) }] } },
    ],
  }),
});

const validFiling = (against) => ({
  against,
  title: 'Missing maggi',
  category: 'mess',
  statement: 'You ate my maggi packet again without asking.',
});

/* ---------- tests ---------- */

test('reports not configured without Redis credentials', async () => {
  const c = client('anyone');
  const r = await c.call('status');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.configured, false);
});

test('accounts: register, login, duplicates and validation', async () => {
  const w = createWorld();
  try {
    const a = client('alice');
    await a.signUp();
    assert.strictEqual(
      (await client('alice').call('register', { username: 'ALICE', passcode: 'another1' })).status,
      409
    );
    assert.strictEqual(
      (await client('x').call('register', { username: 'a b', passcode: 'passcode1' })).status,
      400
    );
    assert.strictEqual(
      (await client('x').call('register', { username: 'okname', passcode: '123' })).status,
      400
    );
    assert.ok(
      ![...w.strings.values()].some((v) => v.includes('passcode1')),
      'passcode must not be stored in plain text'
    );

    const ok = await client('z').call('login', { username: 'Alice', passcode: 'passcode1' });
    assert.strictEqual(ok.status, 200);
    assert.ok(ok.token);
    assert.strictEqual(
      (await client('z').call('login', { username: 'alice', passcode: 'wrong-pass' })).status,
      401
    );
    assert.strictEqual(
      (await client('z').call('login', { username: 'nobody', passcode: 'wrong-pass' })).status,
      401
    );
  } finally {
    w.restore();
  }
});

test('accounts: repeated wrong passcodes lock the account', async () => {
  const w = createWorld();
  try {
    await client('lockme').signUp();
    const attacker = client('attacker');
    let last;
    for (let i = 0; i < 11; i++) {
      last = await attacker.call('login', { username: 'lockme', passcode: `guess-${i}` });
    }
    assert.strictEqual(last.status, 429);
    const owner = await client('owner').call('login', {
      username: 'lockme',
      passcode: 'passcode1',
    });
    assert.strictEqual(owner.status, 429, 'even the right passcode is refused while locked');
  } finally {
    w.restore();
  }
});

test('private actions need a valid token', async () => {
  const w = createWorld();
  try {
    const a = client('alice');
    await a.signUp();
    assert.strictEqual((await client('x').call('sync')).status, 401);
    assert.strictEqual((await a.call('sync', {}, 'garbage.token')).status, 401);
    const tampered = a.token.replace(/.$/, (ch) => (ch === 'A' ? 'B' : 'A'));
    assert.strictEqual((await a.call('sync', {}, tampered)).status, 401);
    assert.strictEqual((await a.call('does_not_exist')).status, 400);
    assert.strictEqual((await a.call('sync')).status, 200);
  } finally {
    w.restore();
  }
});

test('friends: request, accept, mutual request, decline and removal', async () => {
  const w = createWorld();
  try {
    const [a, b, c] = ['alice', 'bob', 'carol'].map(client);
    await Promise.all([a.signUp(), b.signUp(), c.signUp()]);

    assert.strictEqual((await a.call('friend_request', { to: 'alice' })).status, 400);
    assert.strictEqual((await a.call('friend_request', { to: 'ghost' })).status, 404);

    assert.strictEqual((await a.call('friend_request', { to: 'bob' })).result, 'requested');
    assert.deepStrictEqual((await b.call('sync')).incoming, ['alice']);
    assert.deepStrictEqual((await a.call('sync')).outgoing, ['bob']);
    assert.deepStrictEqual(await b.call('badge').then((r) => r.requests), 1);

    assert.strictEqual((await b.call('friend_accept', { from: 'alice' })).result, 'friends');
    assert.deepStrictEqual((await a.call('sync')).friends, ['bob']);
    assert.deepStrictEqual((await b.call('sync')).friends, ['alice']);
    assert.strictEqual((await a.call('friend_request', { to: 'bob' })).status, 409);

    // both sides ask each other: becomes friends immediately
    await b.call('friend_request', { to: 'carol' });
    assert.strictEqual((await c.call('friend_request', { to: 'bob' })).result, 'friends');

    // decline and remove
    await a.call('friend_request', { to: 'carol' });
    await c.call('friend_decline', { from: 'alice' });
    assert.deepStrictEqual((await c.call('sync')).incoming, []);
    await a.call('friend_remove', { user: 'bob' });
    assert.deepStrictEqual((await b.call('sync')).friends, ['carol']);
    assert.strictEqual((await b.call('friend_accept', { from: 'nobody' })).status, 404);
  } finally {
    w.restore();
  }
});

test('cases can only be filed against friends', async () => {
  const w = createWorld();
  try {
    const [a, b, s] = ['alice', 'bob', 'stranger'].map(client);
    await Promise.all([a.signUp(), b.signUp(), s.signUp()]);
    await makeFriends(a, b);

    assert.strictEqual((await a.call('case_file', validFiling('stranger'))).status, 403);
    assert.strictEqual((await a.call('case_file', validFiling('alice'))).status, 400);
    assert.strictEqual(
      (await a.call('case_file', { ...validFiling('bob'), statement: 'short' })).status,
      400
    );
    assert.strictEqual(
      (await a.call('case_file', { ...validFiling('bob'), title: '   ' })).status,
      400
    );

    const filed = await a.call('case_file', validFiling('bob'));
    assert.strictEqual(filed.status, 200);
    assert.strictEqual(filed.case.role, 'claimant');
    assert.strictEqual(filed.case.status, 'pending');
    assert.strictEqual((await b.call('badge')).waiting, 1);
    assert.strictEqual((await s.call('sync')).cases.length, 0);
    assert.strictEqual(
      (await s.call('case_respond', { id: filed.case.id, defense: 'not mine at all' })).status,
      403
    );

    const mine = (await b.call('sync')).cases[0];
    assert.strictEqual(mine.role, 'defendant');
    assert.strictEqual(mine.other, 'alice');
    assert.match(mine.statement, /maggi/);
  } finally {
    w.restore();
  }
});

test('markup in case text is stripped before storage', async () => {
  const w = createWorld();
  try {
    const [a, b] = ['alice', 'bob'].map(client);
    await Promise.all([a.signUp(), b.signUp()]);
    await makeFriends(a, b);
    const r = await a.call('case_file', {
      ...validFiling('bob'),
      title: '<script>alert(1)</script>Noise',
      statement: 'He plays <b>loud</b> music at 3am every day.',
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.case.title, 'alert(1)Noise');
    assert.ok(!r.case.title.includes('<'));
    assert.ok(!r.case.statement.includes('<'));
  } finally {
    w.restore();
  }
});

test('defendant response triggers an AI verdict that is validated', async () => {
  const w = createWorld({
    gemini: geminiAnswer({
      summary: 'Both ate the maggi.',
      claimantBlame: 30,
      defendantBlame: 99,
      ruling: 'Share it.',
      punishment: 'Buy chai.',
      funLine: 'Maggi court!',
      safetyNote: '',
    }),
  });
  process.env.GEMINI_API_KEY = 'fake-key';
  try {
    const [a, b] = ['alice', 'bob'].map(client);
    await Promise.all([a.signUp(), b.signUp()]);
    await makeFriends(a, b);
    const { case: c } = await a.call('case_file', validFiling('bob'));

    assert.strictEqual(
      (await a.call('case_respond', { id: c.id, defense: 'I was hungry' })).status,
      403
    );
    assert.strictEqual((await b.call('case_respond', { id: c.id, defense: 'no' })).status, 400);
    const done = await b.call('case_respond', {
      id: c.id,
      defense: 'I was very hungry and it was lying there.',
    });
    assert.strictEqual(done.status, 200);
    assert.strictEqual(done.case.status, 'judged');
    assert.strictEqual(done.case.verdict.source, 'ai');
    assert.strictEqual(done.case.verdict.claimantBlame, 30);
    assert.strictEqual(done.case.verdict.defendantBlame, 70, 'blame always adds up to 100');
    assert.strictEqual(w.counts.gemini, 1);

    assert.strictEqual(
      (await b.call('case_respond', { id: c.id, defense: 'second try at defence' })).status,
      409
    );
    assert.strictEqual((await b.call('badge')).waiting, 0);
    const seen = (await a.call('sync')).cases[0];
    assert.strictEqual(seen.status, 'judged');
    assert.match(seen.defense, /hungry/);
  } finally {
    w.restore();
  }
});

test('falls back to an offline ruling when the AI is down or misbehaves', async () => {
  for (const gemini of [
    undefined,
    geminiAnswer('this is not json'),
    geminiAnswer({ nonsense: true }),
  ]) {
    const w = createWorld({ gemini });
    process.env.GEMINI_API_KEY = 'fake-key';
    try {
      const [a, b] = ['alice', 'bob'].map(client);
      await Promise.all([a.signUp(), b.signUp()]);
      await makeFriends(a, b);
      const { case: c } = await a.call('case_file', validFiling('bob'));
      const done = await b.call('case_respond', { id: c.id, defense: 'It was not me, honest.' });
      assert.strictEqual(done.status, 200);
      assert.strictEqual(done.case.verdict.source, 'offline');
      assert.strictEqual(done.case.verdict.claimantBlame + done.case.verdict.defendantBlame, 100);
    } finally {
      w.restore();
    }
  }
});

test('judging in absentia only works after 48 hours; claimant can withdraw', async () => {
  const w = createWorld();
  try {
    const [a, b] = ['alice', 'bob'].map(client);
    await Promise.all([a.signUp(), b.signUp()]);
    await makeFriends(a, b);
    const { case: c1 } = await a.call('case_file', validFiling('bob'));
    assert.strictEqual((await a.call('case_default', { id: c1.id })).status, 409);
    assert.strictEqual((await b.call('case_default', { id: c1.id })).status, 403);

    const key = `case:${c1.id}`;
    const stored = JSON.parse(w.strings.get(key));
    stored.created -= 3 * 24 * 60 * 60 * 1000;
    w.strings.set(key, JSON.stringify(stored));
    assert.strictEqual((await a.call('sync')).cases[0].canDefault, true);
    const done = await a.call('case_default', { id: c1.id });
    assert.strictEqual(done.status, 200);
    assert.strictEqual(done.case.defaulted, true);
    assert.strictEqual(done.case.status, 'judged');

    const { case: c2 } = await a.call('case_file', { ...validFiling('bob'), title: 'Second case' });
    assert.strictEqual((await b.call('case_withdraw', { id: c2.id })).status, 403);
    assert.strictEqual((await a.call('case_withdraw', { id: c2.id })).case.status, 'withdrawn');
    assert.strictEqual(
      (await b.call('case_respond', { id: c2.id, defense: 'too late for this one' })).status,
      409
    );
    assert.strictEqual((await b.call('badge')).waiting, 0);
  } finally {
    w.restore();
  }
});

test('limits how many cases can wait for a defence', async () => {
  const w = createWorld();
  try {
    const [a, b] = ['alice', 'bob'].map(client);
    await Promise.all([a.signUp(), b.signUp()]);
    await makeFriends(a, b);
    for (let i = 0; i < 5; i++) {
      assert.strictEqual(
        (await a.call('case_file', { ...validFiling('bob'), title: `Case ${i}` })).status,
        200
      );
    }
    assert.strictEqual(
      (await a.call('case_file', { ...validFiling('bob'), title: 'One too many' })).status,
      429
    );
  } finally {
    w.restore();
  }
});

test('storage outages become a generic 502 without leaking details', async () => {
  const w = createWorld();
  try {
    const a = client('alice');
    await a.signUp();
    const real = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
    const r = await a.call('sync');
    globalThis.fetch = real;
    assert.strictEqual(r.status, 502);
    assert.ok(!/redis|upstash/i.test(r.error));
  } finally {
    w.restore();
  }
});
