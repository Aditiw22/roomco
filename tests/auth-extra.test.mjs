import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const auth = require('../api/_auth.cjs');
const SECRET = 'test-secret';
const DAY = 24 * 60 * 60 * 1000;

test('signed token round-trips to the username', () => {
  const token = auth.signToken('aditi_22', SECRET);
  assert.equal(auth.verifyToken(token, SECRET), 'aditi_22');
});

test('token signed with another secret is rejected', () => {
  const token = auth.signToken('aditi_22', SECRET);
  assert.equal(auth.verifyToken(token, 'other-secret'), null);
});

test('tampered token body is rejected', () => {
  const token = auth.signToken('aditi_22', SECRET);
  const signature = token.split('.')[1];
  const forged = Buffer.from(
    JSON.stringify({ u: 'someone_else', exp: Date.now() + 365 * DAY })
  ).toString('base64url');
  assert.equal(auth.verifyToken(`${forged}.${signature}`, SECRET), null);
});

test('expired token is rejected', () => {
  const token = auth.signToken('aditi_22', SECRET, 0);
  assert.equal(auth.verifyToken(token, SECRET, 31 * DAY), null);
});

test('garbage tokens are rejected', () => {
  assert.equal(auth.verifyToken(undefined, SECRET), null);
  assert.equal(auth.verifyToken('nodot', SECRET), null);
  assert.equal(auth.verifyToken('a.b', SECRET), null);
});

test('passcode hash verifies only the right passcode', async () => {
  const { salt, hash } = await auth.hashPasscode('hunter22');
  assert.equal(await auth.verifyPasscode('hunter22', salt, hash), true);
  assert.equal(await auth.verifyPasscode('hunter23', salt, hash), false);
});

test('normalizeUsername accepts valid names and rejects invalid ones', () => {
  assert.equal(auth.normalizeUsername('  Aditi_22 '), 'aditi_22');
  assert.equal(auth.normalizeUsername('a b'), '');
  assert.equal(auth.normalizeUsername(null), '');
});
