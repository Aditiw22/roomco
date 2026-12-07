// Rate limit shared by all server instances through Redis. Without Redis, or if it is
// down, requests pass and the per-instance limit in _guard.cjs still applies.
const { config, redis } = require('./_redis.cjs');

async function sharedLimit(key, limit, windowSeconds) {
  const cfg = config();
  if (!cfg) {
    return true;
  }
  try {
    const name = `rl:${key}`;
    const [, count] = await redis(cfg, [
      ['SET', name, 0, 'NX', 'EX', windowSeconds],
      ['INCR', name],
    ]);
    return count <= limit;
  } catch (e) {
    return true;
  }
}

module.exports = { sharedLimit };
