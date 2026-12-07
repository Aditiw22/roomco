// Shared helpers for serverless endpoints (underscore prefix = not deployed as a route)
const hits = new Map();

/**
 * Sanitize.
 * @param {*} input - Input.
 * @param {number} max - Max.
 */
function sanitize(input, max = 1000) {
  if (typeof input !== 'string') {
    return '';
  }
  return (
    input
      // eslint-disable-next-line no-control-regex -- intentional: strip control characters from untrusted input
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/[<>]/g, '')
      .trim()
      .slice(0, max)
  );
}

/**
 * Rate limit.
 * @param {*} ip - Ip.
 * @param {number} limit - Limit.
 * @param {*} windowMs - Window ms.
 * @param {*} now - Now.
 */
function rateLimit(ip, limit = 20, windowMs = 60000, now = Date.now()) {
  const rec = hits.get(ip) || { count: 0, start: now };
  if (now - rec.start > windowMs) {
    rec.count = 0;
    rec.start = now;
  }
  rec.count++;
  hits.set(ip, rec);
  return rec.count <= limit;
}

/**
 * Client ip.
 * @param {*} req - Req.
 */
function clientIp(req) {
  return String((req.headers && req.headers['x-forwarded-for']) || 'unknown')
    .split(',')[0]
    .trim();
}

/**
 * Guard.
 * @param {Object} options - Options object.
 */
function guard(req, res, { maxBody = 100000 } = {}) {
  if (!rateLimit(clientIp(req))) {
    res.status(429).json({ error: 'Too many requests. Slow down, judge is tired.' });
    return false;
  }
  const size = Number((req.headers && req.headers['content-length']) || 0);
  if (size > maxBody) {
    res.status(413).json({ error: 'Payload too large' });
    return false;
  }
  return true;
}

const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const IMAGE_DATA_URL = /^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const PURE_BASE64 = /^[A-Za-z0-9+/=\r\n]+$/;
const MIN_RAW_IMAGE_LENGTH = 20000;

/**
 * Clean text.
 * @param {string} text - Text.
 * @param {number} max - Max.
 */
function cleanText(text, max) {
  return (
    text
      // eslint-disable-next-line no-control-regex -- intentional: strip control characters from untrusted input
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/[<>]/g, '')
      .trim()
      .slice(0, max)
  );
}

const SANITIZE_DEFAULTS = {
  maxString: 4000,
  maxImage: 4000000,
  maxImages: 3,
  maxDepth: 8,
  maxItems: 200,
  maxKeys: 50,
};

/**
 * Sanitize a string, letting a limited number of image data URLs through.
 * @param {string} value - String value.
 * @param {Object} o - Sanitize options and state.
 * @returns {string} Clean string.
 */
function sanitizeString(value, o) {
  const looksLikeImage =
    value.length <= o.maxImage &&
    (IMAGE_DATA_URL.test(value) ||
      (value.length >= MIN_RAW_IMAGE_LENGTH && PURE_BASE64.test(value)));
  if (looksLikeImage && o.state.images < o.maxImages) {
    o.state.images += 1;
    return value;
  }
  return cleanText(value, o.maxString);
}

/**
 * Sanitize a number, boolean or null.
 * @param {*} value - Scalar value.
 * @returns {*} Safe scalar.
 */
function sanitizeScalar(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  return value;
}

/**
 * Sanitize the allowed keys of an object.
 * @param {Object} value - Object value.
 * @param {Object} o - Sanitize options and state.
 * @param {number} depth - Current depth.
 * @returns {Object} Clean object.
 */
function sanitizeObject(value, o, depth) {
  const out = {};
  for (const key of Object.keys(value).slice(0, o.maxKeys)) {
    if (!BLOCKED_KEYS.has(key)) {
      out[key] = sanitizeDeep(value[key], o, depth + 1);
    }
  }
  return out;
}

/**
 * Recursively sanitize a value.
 * @param {*} value - Any value.
 * @param {Object} [options] - Limits.
 * @param {number} [depth] - Current depth.
 * @returns {*} Clean value.
 */
function sanitizeDeep(value, options = {}, depth = 0) {
  const o = { ...SANITIZE_DEFAULTS, ...options };
  if (!o.state) {
    o.state = { images: 0 };
  }
  if (typeof value === 'string') {
    return sanitizeString(value, o);
  }
  if (typeof value === 'number' || typeof value === 'boolean' || value === null) {
    return sanitizeScalar(value);
  }
  if (depth >= o.maxDepth) {
    return null;
  }
  if (Array.isArray(value)) {
    return value.slice(0, o.maxItems).map((v) => sanitizeDeep(v, o, depth + 1));
  }
  if (value && typeof value === 'object') {
    return sanitizeObject(value, o, depth);
  }
  return null;
}

module.exports = {
  sanitizeDeep,
  sanitize,
  rateLimit,
  clientIp,
  guard,
  _hits: hits,
};
