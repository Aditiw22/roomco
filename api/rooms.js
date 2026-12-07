/**
 * RoomCo shared leaderboard.
 *
 * GET  /api/rooms -> { configured, rooms }  (rooms is an array of room documents)
 * POST /api/rooms -> stores or updates one room document (must contain an `id`)
 *
 * Data lives in Upstash Redis (REST API). Without the environment variables the endpoint
 * keeps its old placeholder behaviour, so the app falls back to browser-only progress.
 */
const crypto = require('node:crypto');
const { rateLimit, clientIp, sanitizeDeep } = require('./_guard.cjs');
const { config, redis } = require('./_redis.cjs');

const INDEX_KEY = 'rc:rooms';
const KEY_PREFIX = 'rc:room:';
const OWNER_PREFIX = 'rc:owner:';
const OWNER_KEY_RE = /^[a-f0-9]{32}$/;
const TTL_SECONDS = 30 * 24 * 60 * 60;
const MAX_ROOMS = 1000;
const MAX_LIST = 300;
const MAX_DOC_BYTES = 16000;
const MAX_REQUEST_BYTES = 40000;

const hashId = (id) => crypto.createHash('sha256').update(id).digest('hex').slice(0, 32);

async function listRooms(cfg) {
  const [members] = await redis(cfg, [['SMEMBERS', INDEX_KEY]]);
  if (!Array.isArray(members) || members.length === 0) {
    return [];
  }
  const [values] = await redis(cfg, [['MGET', ...members.map((h) => KEY_PREFIX + h)]]);
  const rooms = [];
  const stale = [];
  values.forEach((raw, i) => {
    if (!raw) {
      return stale.push(members[i]);
    }
    try {
      rooms.push(JSON.parse(raw));
    } catch (e) {
      stale.push(members[i]);
    }
  });
  if (stale.length) {
    await redis(cfg, [['SREM', INDEX_KEY, ...stale]]).catch(() => {});
  }
  rooms.sort((a, b) => (b._updated || 0) - (a._updated || 0));
  return rooms.slice(0, MAX_LIST);
}

function readBody(req) {
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch (e) {
      return null;
    }
  }
  return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
}

async function saveRoom(cfg, req, res) {
  const size = Number((req.headers && req.headers['content-length']) || 0);
  if (size > MAX_REQUEST_BYTES) {
    return res.status(413).json({ error: 'Payload too large' });
  }
  const body = readBody(req);
  if (!body) {
    return res.status(400).json({ error: 'Expected a JSON object' });
  }

  const { key, ...fields } = body;
  if (typeof key !== 'string' || !OWNER_KEY_RE.test(key)) {
    return res.status(400).json({ error: 'Room key is required' });
  }

  const doc = sanitizeDeep(fields, {
    maxString: 200,
    maxDepth: 4,
    maxItems: 100,
    maxKeys: 40,
    maxImages: 0,
  });
  const id = doc.id === undefined || doc.id === null ? '' : String(doc.id).trim();
  if (!id) {
    return res.status(400).json({ error: 'Room id is required' });
  }
  doc.id = id;
  doc._updated = Date.now();

  const json = JSON.stringify(doc);
  if (json.length > MAX_DOC_BYTES) {
    return res.status(413).json({ error: 'Room data too large' });
  }

  const hash = hashId(id);
  const [isMember, count] = await redis(cfg, [
    ['SISMEMBER', INDEX_KEY, hash],
    ['SCARD', INDEX_KEY],
  ]);
  if (!isMember && count >= MAX_ROOMS) {
    return res.status(429).json({ error: 'Leaderboard is full' });
  }

  const owner = crypto.createHash('sha256').update(key).digest('hex');
  const [, storedOwner] = await redis(cfg, [
    ['SET', OWNER_PREFIX + hash, owner, 'NX', 'EX', TTL_SECONDS],
    ['GET', OWNER_PREFIX + hash],
  ]);
  if (storedOwner !== owner) {
    return res.status(403).json({ error: 'This room belongs to another device' });
  }

  await redis(cfg, [
    ['EXPIRE', OWNER_PREFIX + hash, TTL_SECONDS],
    ['SET', KEY_PREFIX + hash, json, 'EX', TTL_SECONDS],
    ['SADD', INDEX_KEY, hash],
  ]);
  return res.status(200).json({ ok: true });
}

module.exports = async (req, res) => {
  const method = req.method;
  if (method !== 'GET' && method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const cfg = config();
  if (!cfg) {
    res.setHeader('Cache-Control', 'no-store');
    if (method === 'GET') {
      return res.status(200).json({ configured: false, rooms: [] });
    }
    return res.status(204).end();
  }

  // Generous limits: a whole hostel can share one IP address.
  if (!rateLimit(`${clientIp(req)}:${method}`, method === 'POST' ? 120 : 300)) {
    return res.status(429).json({ error: 'Too many requests' });
  }

  try {
    if (method === 'GET') {
      const rooms = await listRooms(cfg);
      res.setHeader('Cache-Control', 'public, s-maxage=10, stale-while-revalidate=30');
      return res.status(200).json({ configured: true, rooms });
    }
    return await saveRoom(cfg, req, res);
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'Leaderboard store unavailable' });
  }
};
