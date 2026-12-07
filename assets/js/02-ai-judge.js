/**
 * RoomCo - Ai judge
 *
 * Part of the browser app. Scripts in this folder load in numeric order (see index.html)
 * and share one global scope, so later files can use functions declared in earlier ones.
 */

/* ---------- AI judge ---------- */
let aiOn = false;
const samplePromise = (
  window.claude && window.claude.use ? window.claude.use('sample') : Promise.resolve(null)
).catch(() => null);
/**
 * Set ai.
 * @param {*} on - On.
 */
function setAI(on) {
  aiOn = on;
  $('#aiPill').classList.toggle('on', on);
  $('#aiText').textContent = on ? 'AI judge online' : 'Offline judge mode';
}
/* AI backend: Claude inside the artifact viewer, or /api/judge (Gemini) when hosted on Vercel */
const onWeb = /^https?:$/.test(location.protocol);
const aiReady = samplePromise
  .then(async (s) => {
    if (s) {
      return 'claude';
    }
    if (!onWeb) {
      return null;
    }
    try {
      const r = await fetch('/api/judge');
      if (!r.ok) {
        return null;
      }
      const j = await r.json();
      return j && j.configured ? 'api' : null;
    } catch (e) {
      return null;
    }
  })
  .then((m) => {
    setAI(!!m);
    return m;
  });
/**
 * Shrink.
 * @param {*} file - File.
 */
function shrink(file) {
  return new Promise((res, rej) => {
    const img = new Image(),
      u = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 1024 / Math.max(img.width, img.height)),
        c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      res(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(u);
      rej(new Error('bad image'));
    };
    img.src = u;
  });
}
const AI_OFF_CODES = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled'];

/**
 * Ask the server-side judge.
 * @param {string} prompt - Prompt text.
 * @param {*} images - Optional image input.
 * @returns {Promise<Object|null>} Verdict or null.
 */
async function askJudgeApi(prompt, images) {
  try {
    const body = { prompt };
    if (images) {
      body.image = await shrink(images);
    }
    const r = await fetch('/api/judge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (r.status === 429) {
      toast('Judge thak gaye 😮‍💨 thodi der baad try karo');
      return null;
    }
    if (!r.ok) {
      throw new Error(`api ${r.status}`);
    }
    return await r.json();
  } catch (e) {
    toast('Network ka jhol, offline judge se kaam chalate hain');
    return null;
  }
}

/**
 * Tell the user why the host-provided judge failed.
 * @param {*} e - Error with an optional code.
 */
function toastSamplingError(e) {
  const c = e && e.code;
  if (AI_OFF_CODES.includes(c)) {
    setAI(false);
    toast('AI judge chutti pe hai, offline judge faisla dega');
  } else if (c === 'rate_limited') {
    toast('Judge thak gaye 😮‍💨 thodi der baad try karo');
  } else if (c === 'refused') {
    toast('Judge ne case reject kar diya, kuch aur likho');
  } else if (c !== 'cancelled') {
    toast('Network ka jhol, offline judge se kaam chalate hain');
  }
}

/**
 * Ask the host-provided judge.
 * @param {string} prompt - Prompt text.
 * @param {{images: *, fresh: boolean}} options - Options.
 * @returns {Promise<Object|null>} Verdict or null.
 */
async function askJudgeSampling(prompt, { images, fresh }) {
  const s = await samplePromise;
  if (!s) {
    return null;
  }
  const opts = { modelTier: 'quick' };
  if (fresh) {
    opts.cache = false;
  }
  if (images) {
    const lim = await s.limits().catch(() => null);
    if (lim && lim.images) {
      opts.images = images;
    }
  }
  try {
    return await s.json(prompt, opts);
  } catch (e) {
    toastSamplingError(e);
    return null;
  }
}

/**
 * Ask the AI judge using whichever backend is ready.
 * @param {string} prompt - Prompt text.
 * @param {{images: *, fresh: boolean}} [options] - Options.
 * @returns {Promise<Object|null>} Verdict or null.
 */
async function askJudge(prompt, { images, fresh } = {}) {
  const mode = await aiReady;
  if (!mode) {
    return null;
  }
  if (mode === 'api') {
    return askJudgeApi(prompt, images);
  }
  return askJudgeSampling(prompt, { images, fresh });
}
/**
 * Has image support.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function hasImageSupport() {
  if ((await aiReady) === 'api') {
    return true;
  }
  const s = await samplePromise;
  if (!s) {
    return false;
  }
  const l = await s.limits().catch(() => null);
  return !!(l && l.images);
}
