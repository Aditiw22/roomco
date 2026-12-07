import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = readFileSync(path.join(root, 'assets/js/02-ai-judge.js'), 'utf8');
const start = file.indexOf('async function askJudge(');
assert.ok(start >= 0, 'askJudge not found in 02-ai-judge.js');
const source = file.slice(start, file.indexOf('\n}\n', start) + 2);

const reply = (status, data) => async () => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => data,
});

function load({ ready = true, fetch, shrink } = {}) {
  const toasts = [];
  const sandbox = {
    aiReady: Promise.resolve(ready),
    shrink: shrink || (async () => 'data:image/jpeg;base64,AAAA'),
    toast: (message) => toasts.push(message),
    fetch: fetch || reply(200, {}),
  };
  const askJudge = vm.runInNewContext(`${source}\naskJudge;`, sandbox);
  return { askJudge, toasts };
}

test('returns null without calling the API when AI is unavailable', async () => {
  let called = false;
  const { askJudge } = load({
    ready: false,
    fetch: async () => {
      called = true;
      return reply(200, {})();
    },
  });
  assert.equal(await askJudge({ type: 'mess' }), null);
  assert.equal(called, false);
});

test('rate limit (429) returns null and shows one toast', async () => {
  const { askJudge, toasts } = load({ fetch: reply(429, {}) });
  assert.equal(await askJudge({ type: 'mess' }), null);
  assert.equal(toasts.length, 1);
});

test('server error returns null and shows one toast', async () => {
  const { askJudge, toasts } = load({ fetch: reply(500, {}) });
  assert.equal(await askJudge({ type: 'room' }), null);
  assert.equal(toasts.length, 1);
});

test('network failure returns null and shows one toast', async () => {
  const { askJudge, toasts } = load({
    fetch: async () => {
      throw new Error('offline');
    },
  });
  assert.equal(await askJudge({ type: 'room' }), null);
  assert.equal(toasts.length, 1);
});

test('success posts the facts to /api/judge and returns the verdict', async () => {
  let seen;
  const { askJudge, toasts } = load({
    fetch: async (url, options) => {
      seen = { url, options };
      return reply(200, { verdict: 'GUILTY' })();
    },
  });
  const result = await askJudge({ type: 'mess', dish: 'dal' });
  assert.deepEqual(result, { verdict: 'GUILTY' });
  assert.equal(seen.url, '/api/judge');
  assert.equal(seen.options.method, 'POST');
  assert.deepEqual(JSON.parse(seen.options.body), { type: 'mess', dish: 'dal' });
  assert.equal(toasts.length, 0);
});

test('a photo is shrunk and sent as body.image', async () => {
  let body;
  const { askJudge } = load({
    shrink: async () => 'data:image/jpeg;base64,BBBB',
    fetch: async (url, options) => {
      body = JSON.parse(options.body);
      return reply(200, {})();
    },
  });
  await askJudge({ type: 'mess' }, { name: 'plate.jpg' });
  assert.equal(body.image, 'data:image/jpeg;base64,BBBB');
});
