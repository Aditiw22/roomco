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

  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') {
    return res.status(200).json({ configured: Boolean(process.env.GEMINI_API_KEY) });
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({ error: 'AI judge not configured' });
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ error: 'Invalid JSON' });
      }
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ error: 'Invalid request' });
    }
    const { prompt, image } = body;
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > MAX_PROMPT_CHARS) {
      return res.status(400).json({ error: 'Prompt must be between 1 and 8000 characters' });
    }
    const parts = [{ text: prompt }];
    if (image !== undefined) {
      if (typeof image !== 'string') {
        return res.status(400).json({ error: 'Invalid image data' });
      }
      const match = image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
      if (!match || !ALLOWED_IMAGE_TYPES.has(match[1].toLowerCase())) {
        return res.status(400).json({ error: 'Unsupported image type' });
      }
      if (Math.ceil(match[2].length * 0.75) > MAX_IMAGE_BYTES) {
        return res.status(413).json({ error: 'Image exceeds 3 MB' });
      }
      parts.push({ inline_data: { mime_type: match[1], data: match[2] } });
    }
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
      return res.status(429).json({ error: 'AI rate limit reached' });
    }
    if (!upstream.ok) {
      return res.status(502).json({ error: 'AI service unavailable' });
    }
    const data = await upstream.json();
    const text = (data.candidates || [])
      .flatMap((c) => c.content?.parts || [])
      .map((p) => p.text || '')
      .join('')
      .trim();
    if (!text) {
      return res.status(502).json({ error: 'AI returned an empty response' });
    }
    const parsed = JSON.parse(text.replace(/```json|```/g, '').trim());
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return res.status(502).json({ error: 'Invalid AI response' });
    }
    return res.status(200).json(parsed);
  } catch (error) {
    console.error('RoomCo judge error:', error?.message || 'Unknown error');
    return res.status(500).json({ error: 'Judge request failed' });
  }
};
