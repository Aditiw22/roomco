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
 * Lowercase and validate a username.
 * @param {unknown} value - Raw username input.
 * @returns {string} The normalized username, or an empty string when invalid.
 */
function normalizeUsername(value) {
  const name = String(value === undefined || value === null ? '' : value)
    .trim()
    .toLowerCase();
  return USERNAME_RE.test(name) ? name : '';
}

/**
 * Check passcode type and length limits.
 * @param {unknown} value - Raw passcode input.
 * @returns {boolean} True when the passcode is acceptable.
 */
function validPasscode(value) {
  return (
    typeof value === 'string' &&
    value.length >= MIN_PASSCODE_LENGTH &&
    value.length <= MAX_PASSCODE_LENGTH
  );
}

let warnedFallback = false;

function secretFor(cfg) {
  if (process.env.AUTH_SECRET) {
    return process.env.AUTH_SECRET;
  }
  if (!warnedFallback && process.env.VERCEL_ENV === 'production') {
    warnedFallback = true;
    process.stderr.write(
      'AUTH_SECRET is not set: deriving the signing key from the Redis token. Set AUTH_SECRET in Vercel.\n'
    );
  }
  return crypto.createHash('sha256').update(`roomco-auth:${cfg.token}`).digest('hex');
}

/**
 * Hash a passcode with scrypt and a per-user salt.
 * @param {string} passcode - Plain passcode.
 * @param {string} [saltHex] - Existing salt in hex; a random one is generated when omitted.
 * @returns {Promise<{salt: string, hash: string}>} Salt and hash, both hex encoded.
 */
async function hashPasscode(passcode, saltHex = crypto.randomBytes(16).toString('hex')) {
  const key = await scrypt(passcode, Buffer.from(saltHex, 'hex'), 32);
  return { salt: saltHex, hash: key.toString('hex') };
}

/**
 * Compare a passcode with a stored hash in constant time.
 * @param {string} passcode - Plain passcode to check.
 * @param {string} saltHex - Stored salt in hex.
 * @param {string} hashHex - Stored hash in hex.
 * @returns {Promise<boolean>} True when the passcode matches.
 */
async function verifyPasscode(passcode, saltHex, hashHex) {
  const key = await scrypt(passcode, Buffer.from(saltHex, 'hex'), 32);
  const expected = Buffer.from(hashHex, 'hex');
  return key.length === expected.length && crypto.timingSafeEqual(key, expected);
}

const sign = (body, secret) => crypto.createHmac('sha256', secret).update(body).digest('base64url');

/**
 * Create a signed token that expires after TOKEN_TTL_MS.
 * @param {string} username - Normalized username.
 * @param {string} secret - HMAC signing secret.
 * @param {number} [now] - Current time in ms, injectable for tests.
 * @returns {string} Token in the form body.signature.
 */
function signToken(username, secret, now = Date.now()) {
  const body = Buffer.from(JSON.stringify({ u: username, exp: now + TOKEN_TTL_MS })).toString(
    'base64url'
  );
  return `${body}.${sign(body, secret)}`;
}

/**
 * Verify a token signature and expiry.
 * @param {unknown} token - Token from the client.
 * @param {string} secret - HMAC signing secret.
 * @param {number} [now] - Current time in ms, injectable for tests.
 * @returns {string|null} The username, or null when the token is invalid or expired.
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
 * Read the bearer token from the Authorization header.
 * @param {{headers?: Record<string, string>}} req - Incoming request.
 * @returns {string} The token, or an empty string when absent.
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
