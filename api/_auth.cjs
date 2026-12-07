/**
 * Accounts for the online features: scrypt-hashed passcodes and signed, expiring tokens.
 * The signing secret is AUTH_SECRET, or a key derived from the Redis token when unset.
 */
const crypto = require('node:crypto');
const { promisify } = require('node:util');

const scrypt = promisify(crypto.scrypt);

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const MIN_PASSCODE_LENGTH = 6;
const MAX_PASSCODE_LENGTH = 100;
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Normalize username.
 * @param {string} value - Value.
 */
function normalizeUsername(value) {
  const name = String(value === undefined || value === null ? '' : value)
    .trim()
    .toLowerCase();
  return USERNAME_RE.test(name) ? name : '';
}

/**
 * Valid passcode.
 * @param {string} value - Value.
 */
function validPasscode(value) {
  return (
    typeof value === 'string' &&
    value.length >= MIN_PASSCODE_LENGTH &&
    value.length <= MAX_PASSCODE_LENGTH
  );
}

/**
 * Secret for.
 * @param {*} cfg - Cfg.
 */
function secretFor(cfg) {
  return (
    process.env.AUTH_SECRET ||
    crypto.createHash('sha256').update(`roomco-auth:${cfg.token}`).digest('hex')
  );
}

/**
 * Hash passcode.
 * @param {*} passcode - Passcode.
 * @param {*} saltHex - Salt hex.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function hashPasscode(passcode, saltHex = crypto.randomBytes(16).toString('hex')) {
  const key = await scrypt(passcode, Buffer.from(saltHex, 'hex'), 32);
  return { salt: saltHex, hash: key.toString('hex') };
}

/**
 * Verify passcode.
 * @param {*} passcode - Passcode.
 * @param {*} saltHex - Salt hex.
 * @param {*} hashHex - Hash hex.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function verifyPasscode(passcode, saltHex, hashHex) {
  const key = await scrypt(passcode, Buffer.from(saltHex, 'hex'), 32);
  const expected = Buffer.from(hashHex, 'hex');
  return key.length === expected.length && crypto.timingSafeEqual(key, expected);
}

const sign = (body, secret) => crypto.createHmac('sha256', secret).update(body).digest('base64url');

/**
 * Sign token.
 * @param {string} username - Username.
 * @param {*} secret - Secret.
 * @param {*} now - Now.
 */
function signToken(username, secret, now = Date.now()) {
  const body = Buffer.from(JSON.stringify({ u: username, exp: now + TOKEN_TTL_MS })).toString(
    'base64url'
  );
  return `${body}.${sign(body, secret)}`;
}

/**
 * Verify token.
 * @param {*} token - Token.
 * @param {*} secret - Secret.
 * @param {*} now - Now.
 */
function verifyToken(token, secret, now = Date.now()) {
  if (typeof token !== 'string') {
    return null;
  }
  const [body, signature] = token.split('.');
  if (!body || !signature) {
    return null;
  }
  const given = Buffer.from(signature);
  const expected = Buffer.from(sign(body, secret));
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return payload.exp > now && USERNAME_RE.test(payload.u) ? payload.u : null;
  } catch (e) {
    return null;
  }
}

/**
 * Bearer token.
 * @param {*} req - Req.
 */
function bearerToken(req) {
  const header = (req.headers && req.headers.authorization) || '';
  return header.startsWith('Bearer ') ? header.slice(7) : '';
}

module.exports = {
  normalizeUsername,
  validPasscode,
  secretFor,
  hashPasscode,
  verifyPasscode,
  signToken,
  verifyToken,
  bearerToken,
  MIN_PASSCODE_LENGTH,
};
