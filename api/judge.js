const { guard, sanitizeDeep } = require('./_guard.cjs');
// Secure Gemini proxy for RoomCo. Configure GEMINI_API_KEY in Vercel.
const MAX_PROMPT_CHARS = 8000;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

module.exports = async function judge(req, res) {
  if (req.method === 'POST' && !guard(req, res, { maxBody: 4000000 })) {
    return;
  }
  if (req.method === 'POST' && req.body && typeof req.body === 'object') {
    req.body = sanitizeDeep(req.body);
  }
  if (answerWithoutModel(req, res)) {
    return;
  }

  try {
    const request = parseJudgeRequest(req.body);
    if (request.error) {
      return res.status(request.status).json({ error: request.error });
    }
    const result = await askGemini(request.parts);
    return res.status(result.status).json(result.body);
  } catch (error) {
    console.error('RoomCo judge error:', judgeErrorMessage(error));
    return res.status(500).json({ error: 'Judge request failed' });
  }
};

/**
 * Answer GET, wrong-method and not-configured requests without calling the model.
 * @param {Object} req - Request.
 * @param {Object} res - Response.
 * @returns {boolean} True when a response was already sent.
 */
function answerWithoutModel(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') {
    res.status(200).json({ configured: Boolean(process.env.GEMINI_API_KEY) });
    return true;
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'Method not allowed' });
    return true;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: 'AI judge not configured' });
    return true;
  }
  return false;
}

/**
 * Build a rejection result.
 * @param {number} status - HTTP status.
 * @param {string} error - Message.
 * @returns {{status: number, error: string}} Rejection.
 */
function rejectRequest(status, error) {
  return { status, error };
}

/**
 * Build a model reply result.
 * @param {number} status - HTTP status.
 * @param {Object} body - JSON body.
 * @returns {{status: number, body: Object}} Reply.
 */
function geminiReply(status, body) {
  return { status, body };
}

/**
 * Check the prompt text.
 * @param {*} prompt - Prompt.
 * @returns {boolean} True when valid.
 */
function isValidPrompt(prompt) {
  return typeof prompt === 'string' && Boolean(prompt.trim()) && prompt.length <= MAX_PROMPT_CHARS;
}

/**
 * Validate an inline image data URL.
 * @param {*} image - Data URL.
 * @returns {{part: Object}|{status: number, error: string}} Part or rejection.
 */
function parseJudgeImage(image) {
  if (typeof image !== 'string') {
    return rejectRequest(400, 'Invalid image data');
  }
  const match = image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match || !ALLOWED_IMAGE_TYPES.has(match[1].toLowerCase())) {
    return rejectRequest(400, 'Unsupported image type');
  }
  if (Math.ceil(match[2].length * 0.75) > MAX_IMAGE_BYTES) {
    return rejectRequest(413, 'Image exceeds 3 MB');
  }
  return { part: { inline_data: { mime_type: match[1], data: match[2] } } };
}

/**
 * Validate the request body and build the model parts.
 * @param {*} raw - Request body.
 * @returns {{parts: Array}|{status: number, error: string}} Parts or rejection.
 */
function parseJudgeRequest(raw) {
  let body = raw;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return rejectRequest(400, 'Invalid JSON');
    }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return rejectRequest(400, 'Invalid request');
  }
  if (!isValidPrompt(body.prompt)) {
    return rejectRequest(400, 'Prompt must be between 1 and 8000 characters');
  }
  const parts = [{ text: body.prompt }];
  if (body.image === undefined) {
    return { parts };
  }
  const imagePart = parseJudgeImage(body.image);
  if (imagePart.error) {
    return imagePart;
  }
  parts.push(imagePart.part);
  return { parts };
}

/**
 * Join the text parts of a Gemini response.
 * @param {Object} data - Gemini response.
 * @returns {string} Text.
 */
function geminiText(data) {
  return (data.candidates || [])
    .flatMap((c) => c.content?.parts || [])
    .map((p) => p.text || '')
    .join('')
    .trim();
}

/**
 * Message of an unknown error, safe to log.
 * @param {*} error - Error.
 * @returns {string} Message.
 */
function judgeErrorMessage(error) {
  return (error && error.message) || 'Unknown error';
}

/**
 * Call Gemini and map the answer to a status and body.
 * @param {Array} parts - Content parts.
 * @returns {Promise<{status: number, body: Object}>} Reply.
 */
async function askGemini(parts) {
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const upstream = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': process.env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.7 },
      }),
    }
  );
  if (upstream.status === 429) {
    return geminiReply(429, { error: 'AI rate limit reached' });
  }
  if (!upstream.ok) {
    return geminiReply(502, { error: 'AI service unavailable' });
  }
  const text = geminiText(await upstream.json());
  if (!text) {
    return geminiReply(502, { error: 'AI returned an empty response' });
  }
  const parsed = JSON.parse(text.replace(/```json|```/g, '').trim());
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return geminiReply(502, { error: 'Invalid AI response' });
  }
  return geminiReply(200, parsed);
}
