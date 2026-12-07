/**
 * Online features: accounts, friends and friend-vs-friend cases.
 *
 * POST /api/social  { action, ...fields }   (Authorization: Bearer <token> for everything but status/register/login)
 *
 * Cases can only be filed against accepted friends. The defendant answers, then the judge rules.
 * Data lives in Upstash Redis; without credentials every action reports `configured: false`.
 */
const crypto = require('node:crypto');
const { config, redis } = require('./_redis.cjs');
const auth = require('./_auth.cjs');
const { judgeCase } = require('./_verdict.cjs');
const { rateLimit, clientIp } = require('./_guard.cjs');

const DAY_MS = 24 * 60 * 60 * 1000;
const USER_TTL = 180 * 24 * 60 * 60;
const CASE_TTL = 90 * 24 * 60 * 60;
const LOCK_TTL = 15 * 60;
const MAX_FAILED_LOGINS = 10;
const MAX_FRIENDS = 200;
const MAX_OPEN_CASES = 5;
const DEFAULT_AFTER_MS = 2 * DAY_MS;
const MAX_BODY_BYTES = 20000;
const CATEGORIES = ['mess', 'room', 'money', 'noise', 'other'];

const key = {
  user: (u) => `u:${u}`,
  friends: (u) => `fr:${u}`,
  incoming: (u) => `frin:${u}`,
  outgoing: (u) => `frout:${u}`,
  cases: (u) => `cases:${u}`,
  awaiting: (u) => `await:${u}`,
  fails: (u) => `fail:${u}`,
  item: (id) => `case:${id}`,
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (status, message) => {
  throw new HttpError(status, message);
};

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const TAGS = /<[^>]*>/g;

/** Plain text only: tags, angle brackets and control characters are removed, then trimmed and capped. */
const clean = (value, max) =>
  String(value === undefined || value === null ? '' : value)
    .replace(TAGS, '')
    .replace(CONTROL_CHARS, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, max);

const one = async (cfg, command) => (await redis(cfg, [command]))[0];

/**
 * Get user.
 * @param {*} cfg - Cfg.
 * @param {string} name - Name.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function getUser(cfg, name) {
  const raw = name ? await one(cfg, ['GET', key.user(name)]) : null;
  return raw ? JSON.parse(raw) : null;
}

/**
 * Load cases.
 * @param {*} cfg - Cfg.
 * @param {string} username - Username.
 * @param {number} limit - Limit.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function loadCases(cfg, username, limit = 50) {
  const ids = await one(cfg, ['ZREVRANGE', key.cases(username), 0, limit - 1]);
  if (!Array.isArray(ids) || ids.length === 0) {
    return [];
  }
  const values = await one(cfg, ['MGET', ...ids.map(key.item)]);
  const cases = [];
  const stale = [];
  values.forEach((raw, i) => (raw ? cases.push(JSON.parse(raw)) : stale.push(ids[i])));
  if (stale.length) {
    await redis(cfg, [['ZREM', key.cases(username), ...stale]]).catch(() => {});
  }
  return cases;
}

/**
 * Load case.
 * @param {*} cfg - Cfg.
 * @param {string} id - Id.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function loadCase(cfg, id) {
  const raw = /^[a-f0-9]{16}$/.test(id) ? await one(cfg, ['GET', key.item(id)]) : null;
  if (!raw) {
    fail(404, 'Case not found');
  }
  return JSON.parse(raw);
}

const saveCase = (cfg, c) =>
  redis(cfg, [['SET', key.item(c.id), JSON.stringify(c), 'EX', CASE_TTL]]);

/**
 * Shape case.
 * @param {*} c - C.
 * @param {*} me - Me.
 * @param {*} now - Now.
 */
function shapeCase(c, me, now = Date.now()) {
  const role = c.claimant === me ? 'claimant' : 'defendant';
  return {
    id: c.id,
    role,
    other: role === 'claimant' ? c.defendant : c.claimant,
    category: c.category,
    title: c.title,
    statement: c.statement,
    defense: c.defense,
    status: c.status,
    created: c.created,
    responded: c.responded || null,
    defaulted: Boolean(c.defaulted),
    verdict: c.verdict || null,
    canDefault:
      role === 'claimant' && c.status === 'pending' && now - c.created >= DEFAULT_AFTER_MS,
  };
}

/* ---------- accounts ---------- */

async function status() {
  return { configured: true };
}

/**
 * Register.
 * @param {Object} options - Options object.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function register({ cfg, body, ip }) {
  if (!rateLimit(`reg:${ip}`, 20, 3600000)) {
    fail(429, 'Too many sign-ups from this network. Try again later.');
  }
  const username = auth.normalizeUsername(body.username);
  if (!username) {
    fail(400, 'Username must be 3-20 characters: letters, numbers or underscore.');
  }
  if (!auth.validPasscode(body.passcode)) {
    fail(400, `Passcode must be at least ${auth.MIN_PASSCODE_LENGTH} characters.`);
  }
  const { salt, hash } = await auth.hashPasscode(body.passcode);
  const record = JSON.stringify({ username, salt, hash, created: Date.now() });
  const created = await one(cfg, ['SET', key.user(username), record, 'NX', 'EX', USER_TTL]);
  if (created !== 'OK') {
    fail(409, 'That username is taken.');
  }
  return { token: auth.signToken(username, auth.secretFor(cfg)), user: username };
}

/**
 * Login.
 * @param {Object} options - Options object.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function login({ cfg, body, ip }) {
  if (!rateLimit(`login:${ip}`, 60, 60000)) {
    fail(429, 'Too many attempts. Try again in a minute.');
  }
  const username = auth.normalizeUsername(body.username);
  const passcode = typeof body.passcode === 'string' ? body.passcode : '';
  const failures = Number((username && (await one(cfg, ['GET', key.fails(username)]))) || 0);
  if (failures >= MAX_FAILED_LOGINS) {
    fail(429, 'Too many wrong attempts. Try again in 15 minutes.');
  }
  const user = await getUser(cfg, username);
  const ok = user
    ? await auth.verifyPasscode(passcode, user.salt, user.hash)
    : (await auth.hashPasscode(passcode), false);
  if (!ok) {
    if (username) {
      await redis(cfg, [
        ['INCR', key.fails(username)],
        ['EXPIRE', key.fails(username), LOCK_TTL],
      ]);
    }
    fail(401, 'Wrong username or passcode.');
  }
  await redis(cfg, [
    ['DEL', key.fails(username)],
    ['EXPIRE', key.user(username), USER_TTL],
  ]);
  return { token: auth.signToken(username, auth.secretFor(cfg)), user: username };
}

/* ---------- friends ---------- */

async function sync({ cfg, me }) {
  const [user, friends, incoming, outgoing] = await redis(cfg, [
    ['GET', key.user(me)],
    ['SMEMBERS', key.friends(me)],
    ['SMEMBERS', key.incoming(me)],
    ['SMEMBERS', key.outgoing(me)],
  ]);
  if (!user) {
    fail(401, 'Account not found. Please sign in again.');
  }
  const now = Date.now();
  const cases = (await loadCases(cfg, me)).map((c) => shapeCase(c, me, now));
  return {
    user: me,
    friends: friends.sort(),
    incoming: incoming.sort(),
    outgoing: outgoing.sort(),
    cases,
  };
}

/**
 * Badge.
 * @param {Object} options - Options object.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function badge({ cfg, me }) {
  const [requests, waiting] = await redis(cfg, [
    ['SCARD', key.incoming(me)],
    ['SCARD', key.awaiting(me)],
  ]);
  return { requests, waiting };
}

/**
 * Make friends.
 * @param {*} cfg - Cfg.
 * @param {*} a - A.
 * @param {*} b - B.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function makeFriends(cfg, a, b) {
  await redis(cfg, [
    ['SADD', key.friends(a), b],
    ['SADD', key.friends(b), a],
    ['SREM', key.incoming(a), b],
    ['SREM', key.incoming(b), a],
    ['SREM', key.outgoing(a), b],
    ['SREM', key.outgoing(b), a],
  ]);
}

/**
 * Friend request.
 * @param {Object} options - Options object.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function friendRequest({ cfg, me, body }) {
  if (!rateLimit(`frreq:${me}`, 20, 3600000)) {
    fail(429, 'Too many friend requests. Try again later.');
  }
  const to = auth.normalizeUsername(body.to);
  if (!to) {
    fail(400, 'Enter a valid username.');
  }
  if (to === me) {
    fail(400, 'You cannot add yourself.');
  }
  if (!(await getUser(cfg, to))) {
    fail(404, 'No player with that username.');
  }
  const [alreadyFriends, theyAskedMe, count] = await redis(cfg, [
    ['SISMEMBER', key.friends(me), to],
    ['SISMEMBER', key.incoming(me), to],
    ['SCARD', key.friends(me)],
  ]);
  if (alreadyFriends) {
    fail(409, 'You are already friends.');
  }
  if (count >= MAX_FRIENDS) {
    fail(429, 'Friend list is full.');
  }
  if (theyAskedMe) {
    await makeFriends(cfg, me, to);
    return { result: 'friends' };
  }
  await redis(cfg, [
    ['SADD', key.incoming(to), me],
    ['SADD', key.outgoing(me), to],
  ]);
  return { result: 'requested' };
}

/**
 * Friend accept.
 * @param {Object} options - Options object.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function friendAccept({ cfg, me, body }) {
  const from = auth.normalizeUsername(body.from);
  const [pending, count] = await redis(cfg, [
    ['SISMEMBER', key.incoming(me), from],
    ['SCARD', key.friends(me)],
  ]);
  if (!from || !pending) {
    fail(404, 'No such friend request.');
  }
  if (count >= MAX_FRIENDS) {
    fail(429, 'Friend list is full.');
  }
  await makeFriends(cfg, me, from);
  return { result: 'friends' };
}

/**
 * Friend decline.
 * @param {Object} options - Options object.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function friendDecline({ cfg, me, body }) {
  const from = auth.normalizeUsername(body.from);
  if (from) {
    await redis(cfg, [
      ['SREM', key.incoming(me), from],
      ['SREM', key.outgoing(from), me],
    ]);
  }
  return { result: 'declined' };
}

/**
 * Friend cancel.
 * @param {Object} options - Options object.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function friendCancel({ cfg, me, body }) {
  const to = auth.normalizeUsername(body.to);
  if (to) {
    await redis(cfg, [
      ['SREM', key.outgoing(me), to],
      ['SREM', key.incoming(to), me],
    ]);
  }
  return { result: 'cancelled' };
}

/**
 * Friend remove.
 * @param {Object} options - Options object.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function friendRemove({ cfg, me, body }) {
  const other = auth.normalizeUsername(body.user);
  if (other) {
    await redis(cfg, [
      ['SREM', key.friends(me), other],
      ['SREM', key.friends(other), me],
    ]);
  }
  return { result: 'removed' };
}

/* ---------- cases ---------- */

async function caseFile({ cfg, me, body }) {
  if (!rateLimit(`file:${me}`, 10, 3600000)) {
    fail(429, 'You are filing too fast. Cool down for a bit.');
  }
  const against = auth.normalizeUsername(body.against);
  if (!against || against === me) {
    fail(400, 'Pick a friend to file the case against.');
  }
  const isFriend = await one(cfg, ['SISMEMBER', key.friends(me), against]);
  if (!isFriend) {
    fail(403, 'You can only file cases against friends.');
  }

  const title = clean(body.title, 100);
  const statement = clean(body.statement, 1000);
  if (!title) {
    fail(400, 'Give the case a short title.');
  }
  if (statement.length < 10) {
    fail(400, 'Describe what happened in at least 10 characters.');
  }
  const category = CATEGORIES.includes(body.category) ? body.category : 'other';

  const open = (await loadCases(cfg, me)).filter(
    (c) => c.claimant === me && c.status === 'pending'
  );
  if (open.length >= MAX_OPEN_CASES) {
    fail(429, `You already have ${MAX_OPEN_CASES} cases waiting for a defence.`);
  }

  const created = Date.now();
  const c = {
    id: crypto.randomBytes(8).toString('hex'),
    claimant: me,
    defendant: against,
    category,
    title,
    statement,
    defense: null,
    status: 'pending',
    created,
    responded: null,
    verdict: null,
  };
  await redis(cfg, [
    ['SET', key.item(c.id), JSON.stringify(c), 'EX', CASE_TTL],
    ['ZADD', key.cases(me), created, c.id],
    ['ZADD', key.cases(against), created, c.id],
    ['SADD', key.awaiting(against), c.id],
  ]);
  return { case: shapeCase(c, me) };
}

/**
 * Finish case.
 * @param {*} cfg - Cfg.
 * @param {*} c - C.
 * @param {*} me - Me.
 * @param {*} defense - Defense.
 * @param {*} defaulted - Defaulted.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function finishCase(cfg, c, me, defense, defaulted) {
  c.defense = defense;
  c.responded = Date.now();
  c.defaulted = defaulted;
  c.verdict = await judgeCase(c);
  c.status = 'judged';
  await saveCase(cfg, c);
  await redis(cfg, [['SREM', key.awaiting(c.defendant), c.id]]);
  return { case: shapeCase(c, me) };
}

/**
 * Case respond.
 * @param {Object} options - Options object.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function caseRespond({ cfg, me, body }) {
  const c = await loadCase(cfg, clean(body.id, 16));
  if (c.defendant !== me) {
    fail(403, 'Only the person the case is against can respond.');
  }
  if (c.status !== 'pending') {
    fail(409, 'This case is already closed.');
  }
  const defense = clean(body.defense, 1000);
  if (defense.length < 5) {
    fail(400, 'Write your side of the story first.');
  }
  return finishCase(cfg, c, me, defense, false);
}

/**
 * Case default.
 * @param {Object} options - Options object.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function caseDefault({ cfg, me, body }) {
  const c = await loadCase(cfg, clean(body.id, 16));
  if (c.claimant !== me) {
    fail(403, 'Only the person who filed the case can ask for this.');
  }
  if (c.status !== 'pending') {
    fail(409, 'This case is already closed.');
  }
  if (Date.now() - c.created < DEFAULT_AFTER_MS) {
    fail(409, 'The other side still has 48 hours to respond.');
  }
  return finishCase(cfg, c, me, '(No defence was filed. Judged in absentia.)', true);
}

/**
 * Case withdraw.
 * @param {Object} options - Options object.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function caseWithdraw({ cfg, me, body }) {
  const c = await loadCase(cfg, clean(body.id, 16));
  if (c.claimant !== me) {
    fail(403, 'Only the person who filed the case can withdraw it.');
  }
  if (c.status !== 'pending') {
    fail(409, 'This case is already closed.');
  }
  c.status = 'withdrawn';
  await saveCase(cfg, c);
  await redis(cfg, [['SREM', key.awaiting(c.defendant), c.id]]);
  return { case: shapeCase(c, me) };
}

/* ---------- routing ---------- */

const PUBLIC_ACTIONS = { status, register, login };
const PRIVATE_ACTIONS = {
  sync,
  badge,
  friend_request: friendRequest,
  friend_accept: friendAccept,
  friend_decline: friendDecline,
  friend_cancel: friendCancel,
  friend_remove: friendRemove,
  case_file: caseFile,
  case_respond: caseRespond,
  case_default: caseDefault,
  case_withdraw: caseWithdraw,
};

/**
 * Parse body.
 * @param {*} req - Req.
 */
function parseBody(req) {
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

/**
 * Own-property check for action tables.
 * @param {Object} table - Action table.
 * @param {string} key - Action name.
 * @returns {boolean} True when the table has the action.
 */
function isOwnAction(table, key) {
  return Object.prototype.hasOwnProperty.call(table, key);
}

/**
 * Apply rate limit and size checks, then parse the JSON body.
 * @param {Object} req - Request.
 * @param {string} ip - Client IP.
 * @returns {Object} Parsed body.
 */
function readSocialBody(req, ip) {
  if (!rateLimit(`soc:${ip}`, 600)) {
    fail(429, 'Too many requests. Slow down.');
  }
  if (Number((req.headers && req.headers['content-length']) || 0) > MAX_BODY_BYTES) {
    fail(413, 'Request too large.');
  }
  const body = parseBody(req);
  if (!body) {
    fail(400, 'Expected a JSON object.');
  }
  return body;
}

/**
 * Run an action that needs a signed-in user.
 * @param {Object} ctx - Config, body, IP, action name and request.
 * @returns {Promise<Object>} Action result.
 */
async function runPrivateAction({ cfg, body, ip, action, req }) {
  if (!isOwnAction(PRIVATE_ACTIONS, action)) {
    fail(400, 'Unknown action.');
  }
  const me = auth.verifyToken(auth.bearerToken(req), auth.secretFor(cfg));
  if (!me) {
    fail(401, 'Please sign in again.');
  }
  if (action !== 'sync' && action !== 'badge' && !(await getUser(cfg, me))) {
    fail(401, 'Account not found. Please sign in again.');
  }
  return PRIVATE_ACTIONS[action]({ cfg, body, ip, me });
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const cfg = config();
  if (!cfg) {
    return res.status(200).json({ configured: false });
  }

  const ip = clientIp(req);
  try {
    const body = readSocialBody(req, ip);
    const action = String(body.action || '');
    const result = isOwnAction(PUBLIC_ACTIONS, action)
      ? await PUBLIC_ACTIONS[action]({ cfg, body, ip })
      : await runPrivateAction({ cfg, body, ip, action, req });
    return res.status(200).json(result);
  } catch (e) {
    if (e instanceof HttpError) {
      return res.status(e.status).json({ error: e.message });
    }
    return res.status(502).json({ error: 'Online service is unavailable right now.' });
  }
};
