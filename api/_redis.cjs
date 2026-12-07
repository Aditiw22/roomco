/**
 * Tiny Upstash Redis REST client shared by the social endpoints.
 * Commands are sent as a pipeline: redis(cfg, [['GET', 'k'], ['SMEMBERS', 's']]) -> [result, result].
 */
function config() {
  const env = process.env;
  const pick = (names) => {
    for (const name of names) {
      if (env[name]) {
        return env[name];
      }
    }
    const prefixed = Object.keys(env).find((k) => env[k] && names.some((n) => k.endsWith(`_${n}`)));
    return prefixed ? env[prefixed] : '';
  };
  const url = pick(['UPSTASH_REDIS_REST_URL', 'KV_REST_API_URL']);
  const token = pick(['UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_TOKEN']);
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
}

/**
 * Redis.
 * @param {*} cfg - Cfg.
 * @param {*} commands - Commands.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function redis(cfg, commands) {
  const response = await fetch(`${cfg.url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if (!response.ok) {
    throw new Error(`Redis responded with ${response.status}`);
  }
  const results = await response.json();
  return results.map((entry) => {
    if (entry.error) {
      throw new Error(entry.error);
    }
    return entry.result;
  });
}

module.exports = { config, redis };
