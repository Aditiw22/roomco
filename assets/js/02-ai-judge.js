/**
 * RoomCo - Ai judge
 *
 * ES module. Shared helpers are imported explicitly; the only global is the RC progress bus (window.RC).
 */

import { $ } from './01-core.js';
import { toast } from './03-sound-toast-confetti.js';

/* ---------- AI judge (Gemini through /api/judge) ---------- */
export let aiOn = false;

function setAI(on) {
  aiOn = on;
  $('#aiPill').classList.toggle('on', on);
  $('#aiText').textContent = on ? 'AI judge online' : 'Offline judge mode';
}

async function checkJudge() {
  if (!/^https?:$/.test(location.protocol)) {
    return false;
  }
  try {
    const r = await fetch('/api/judge');
    return r.ok && Boolean((await r.json()).configured);
  } catch (e) {
    return false;
  }
}
export const onWeb = /^https?:$/.test(location.protocol);
const aiReady = checkJudge().then((on) => {
  setAI(on);
  return on;
});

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
/**
 * Ask the server-side judge.
 * @param {Object} facts - Case facts with a "mess" or "room" type.
 * @param {File} [photo] - Optional plate photo.
 * @returns {Promise<Object|null>} Verdict, or null to use the offline judge.
 */
export async function askJudge(facts, photo) {
  if (!(await aiReady)) {
    return null;
  }
  try {
    const body = { ...facts };
    if (photo) {
      body.image = await shrink(photo);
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

export const hasImageSupport = () => aiReady;
