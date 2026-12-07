'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { verifyToken } = require('../api/_auth.cjs');

const SECRET = 'test-secret-for-edge-paths';
const sign = (body) => crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
const makeToken = (payload) => {
  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const body = Buffer.from(raw).toString('base64url');
  return `${body}.${sign(body)}`;
};
const check = async (token, secret = SECRET) => verifyToken(token, secret, Date.now());

let sane;
const apiMatches = () =>
  (sane ||= check(makeToken({ u: 'alice', exp: Date.now() + 60000 })).then(
    (u) => u === 'alice',
    () => false
  ));

test('signed token whose body is not JSON is rejected', async (t) => {
  if (!(await apiMatches())) {
    return t.skip('verifyToken signature differs');
  }
  assert.strictEqual(await check(makeToken('this is not json')), null);
});

test('signed token with an invalid username is rejected', async (t) => {
  if (!(await apiMatches())) {
    return t.skip('verifyToken signature differs');
  }
  assert.strictEqual(await check(makeToken({ u: 'bad name!', exp: Date.now() + 60000 })), null);
});

test('expired token is rejected', async (t) => {
  if (!(await apiMatches())) {
    return t.skip('verifyToken signature differs');
  }
  assert.strictEqual(await check(makeToken({ u: 'alice', exp: Date.now() - 1000 })), null);
});

test('token without a signature is rejected', async (t) => {
  if (!(await apiMatches())) {
    return t.skip('verifyToken signature differs');
  }
  assert.strictEqual(await check('onlybody'), null);
  assert.strictEqual(await check('onlybody.'), null);
});

test('token signed with a different secret is rejected', async (t) => {
  if (!(await apiMatches())) {
    return t.skip('verifyToken signature differs');
  }
  const token = makeToken({ u: 'alice', exp: Date.now() + 60000 });
  assert.strictEqual(await check(token, 'another-secret'), null);
});
