/**
 * RoomCo - Sound toast confetti
 *
 * Part of the browser app. Scripts in this folder load in numeric order (see index.html)
 * and share one global scope, so later files can use functions declared in earlier ones.
 */

/* ---------- sound / toast / confetti ---------- */
/* sound lab: packs are synthesized tone recipes [f1,f2,wave,vol,dur,delay]; custom uploads override a slot */
const snd = { pack: 'classic', vol: 0.8, names: {}, ...store.get('snd', {}) };
let actx = null;
const bufs = {};
const PACKS = {
  classic: {
    n: '🔔 Classic',
    d: 'Clean pops',
    tap: [[500, 900, 'sine', 0.15, 0.08]],
    hit: [[150, 45, 'triangle', 0.4, 0.2]],
    win: [[392, 1046, 'square', 0.08, 0.4]],
  },
  vine: {
    n: '💥 Vine Boom',
    d: 'Har click dramatic',
    tap: [[300, 120, 'sine', 0.25, 0.12]],
    hit: [
      [110, 32, 'sine', 0.9, 0.75],
      [55, 30, 'triangle', 0.5, 0.75],
    ],
    win: [
      [110, 32, 'sine', 0.9, 0.6],
      [660, 1320, 'square', 0.06, 0.3, 0.15],
    ],
  },
  horn: {
    n: '📯 Airhorn',
    d: 'MLG energy',
    tap: [[880, 880, 'square', 0.06, 0.06]],
    hit: [
      [440, 430, 'sawtooth', 0.12, 0.5],
      [554, 544, 'sawtooth', 0.1, 0.5],
      [660, 650, 'sawtooth', 0.08, 0.5],
    ],
    win: [
      [440, 440, 'sawtooth', 0.1, 0.18],
      [440, 440, 'sawtooth', 0.1, 0.18, 0.22],
      [660, 660, 'sawtooth', 0.1, 0.5, 0.44],
    ],
  },
  arcade: {
    n: '👾 8-bit',
    d: 'Retro game feels',
    tap: [[660, 1320, 'square', 0.08, 0.06]],
    hit: [[200, 60, 'square', 0.12, 0.25]],
    win: [
      [523, 523, 'square', 0.08, 0.1],
      [659, 659, 'square', 0.08, 0.1, 0.1],
      [784, 784, 'square', 0.08, 0.1, 0.2],
      [1046, 1046, 'square', 0.08, 0.3, 0.3],
    ],
  },
  bruh: {
    n: '😐 Bruh',
    d: 'Low effort sigh',
    tap: [[220, 170, 'triangle', 0.2, 0.1]],
    hit: [[160, 80, 'sawtooth', 0.25, 0.45]],
    win: [
      [180, 90, 'sawtooth', 0.2, 0.3],
      [180, 260, 'sawtooth', 0.2, 0.35, 0.3],
    ],
  },
  silent: { n: '🤫 Silent', d: 'Library mode', tap: [], hit: [], win: [] },
};
const SLOTS = [
  ['tap', 'Tap / click', 'Har button'],
  ['hit', 'Gavel + stamp', 'Verdict ka dhamaka'],
  ['win', 'Jeet / confetti', 'Level up, achievements'],
];
/**
 * Ctx.
 */
function ctx() {
  actx = actx || new (window.AudioContext || window.webkitAudioContext)();
  if (actx.state === 'suspended') {
    actx.resume();
  }
  return actx;
}
/**
 * Tone.
 * @param {Object} options - Options object.
 */
function tone(a, [f1, f2, ty, v, d, del = 0]) {
  const t = a.currentTime + del,
    o = a.createOscillator(),
    g = a.createGain();
  o.connect(g);
  g.connect(a.destination);
  o.type = ty;
  o.frequency.setValueAtTime(f1, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + d);
  g.gain.setValueAtTime(Math.max(0.0002, v * snd.vol), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.start(t);
  o.stop(t + d + 0.05);
}
/**
 * B64buf.
 * @param {*} u - U.
 */
function b64buf(u) {
  const s = atob(u.split(',')[1]);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    b[i] = s.charCodeAt(i);
  }
  return b.buffer;
}
/**
 * Load slot.
 * @param {*} slot - Slot.
 * @param {*} ab - Ab.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function loadSlot(slot, ab) {
  try {
    bufs[slot] = await ctx().decodeAudioData(ab);
    return true;
  } catch (e) {
    delete bufs[slot];
    return false;
  }
}
let interacted = false;
addEventListener(
  'pointerdown',
  () => {
    interacted = true;
  },
  { once: true, capture: true }
);
addEventListener(
  'keydown',
  () => {
    interacted = true;
  },
  { once: true, capture: true }
);
/**
 * Play slot.
 * @param {*} slot - Slot.
 * @param {*} tick - Tick.
 */
function playSlot(slot, tick) {
  if (!interacted || (snd.pack === 'silent' && !bufs[slot])) {
    return;
  }
  try {
    const a = ctx();
    if (bufs[slot] && !tick) {
      const s = a.createBufferSource(),
        g = a.createGain();
      s.buffer = bufs[slot];
      g.gain.value = snd.vol;
      s.connect(g);
      g.connect(a.destination);
      s.start();
      return;
    }
    (PACKS[snd.pack] || PACKS.classic)[slot].forEach((r) =>
      tone(a, tick ? [r[0], r[1], r[2], r[3] * 0.6, 0.03] : r)
    );
  } catch (e) {}
}
/**
 * Sfx.
 * @param {*} kind - Kind.
 */
function sfx(kind) {
  playSlot(
    { pop: 'tap', tick: 'tap', thud: 'hit', stamp: 'hit', win: 'win' }[kind] || 'tap',
    kind === 'tick'
  );
}
/**
 * Save snd.
 */
function saveSnd() {
  const keep = { pack: snd.pack, vol: snd.vol, names: snd.names };
  SLOTS.forEach(([k]) => {
    if (snd[`c_${k}`]) {
      keep[`c_${k}`] = snd[`c_${k}`];
    }
  });
  try {
    localStorage.setItem('hc_snd', JSON.stringify(keep));
  } catch (e) {
    toast('Browser storage full, sound sirf is session mein chalega');
  }
}
SLOTS.forEach(([k]) => {
  if (snd[`c_${k}`]) {
    try {
      const ab = b64buf(snd[`c_${k}`]);
      const once = () => {
        loadSlot(k, ab);
        removeEventListener('pointerdown', once);
      };
      addEventListener('pointerdown', once);
    } catch (e) {}
  }
});
/**
 * Render sound.
 */
function renderSound() {
  const P = $('#packs');
  P.textContent = '';
  Object.entries(PACKS).forEach(([id, p]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pack';
    b.setAttribute('aria-pressed', snd.pack === id ? 'true' : 'false');
    const t = document.createElement('span');
    t.textContent = p.n;
    const d = document.createElement('small');
    d.textContent = p.d;
    b.append(t, d);
    b.addEventListener('click', () => {
      snd.pack = id;
      saveSnd();
      renderSound();
      playSlot('hit');
    });
    P.appendChild(b);
  });
  $('#vol').value = snd.vol;
  const S = $('#slots');
  S.textContent = '';
  SLOTS.forEach(([k, name, desc]) => {
    const row = document.createElement('div');
    row.className = 'slot';
    const info = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = name;
    const sm = document.createElement('small');
    sm.textContent = bufs[k] ? `🎵 ${snd.names[k] || 'custom sound'}` : `${desc} · pack wala sound`;
    info.append(b, sm);
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'audio/*';
    inp.className = 'sr';
    inp.id = `snd-${k}`;
    const btns = document.createElement('div');
    btns.className = 'slot-btns';
    const up = document.createElement('label');
    up.className = 'btn sun sm';
    up.htmlFor = inp.id;
    up.textContent = '⬆️ Upload';
    const test = document.createElement('button');
    test.type = 'button';
    test.className = 'btn white sm';
    test.textContent = '▶️ Test';
    test.addEventListener('click', () => playSlot(k));
    const rs = document.createElement('button');
    rs.type = 'button';
    rs.className = 'btn white sm';
    rs.textContent = '↺ Reset';
    rs.hidden = !bufs[k];
    rs.addEventListener('click', () => {
      delete bufs[k];
      delete snd[`c_${k}`];
      delete snd.names[k];
      saveSnd();
      renderSound();
      toast(`${name} wapas pack sound pe`);
    });
    inp.addEventListener('change', () => {
      const f = inp.files[0];
      if (!f) {
        return;
      }
      if (!/^audio\//.test(f.type)) {
        toast('Audio file daalo bhai 🎵');
        return;
      }
      const r1 = new FileReader();
      r1.onload = async () => {
        const ok = await loadSlot(k, r1.result);
        if (!ok) {
          toast('Ye file play nahi hui, mp3 ya wav try karo');
          return;
        }
        snd.names[k] = f.name;
        if (f.size <= 800 * 1024) {
          const r2 = new FileReader();
          r2.onload = () => {
            snd[`c_${k}`] = r2.result;
            saveSnd();
          };
          r2.readAsDataURL(f);
        } else {
          delete snd[`c_${k}`];
          toast('File badi hai: is session mein chalegi, save nahi hogi');
        }
        playSlot(k);
        renderSound();
        toast(`🎧 ${name} set ho gaya`);
        if (window.RC) {
          RC.bump('sound');
        }
      };
      r1.readAsArrayBuffer(f);
    });
    btns.append(up, test, rs);
    row.append(info, btns, inp);
    S.appendChild(row);
  });
}
$('#vol').addEventListener('input', (e) => {
  snd.vol = Number(e.target.value);
  saveSnd();
});
$('#vol').addEventListener('change', () => playSlot('tap'));
/**
 * Open drawer.
 * @param {*} o - O.
 */
function openDrawer(o) {
  $('#drawer').hidden = !o;
  $('#backdrop').hidden = !o;
  if (o) {
    renderSound();
    $('#closeDrawer').focus();
  } else {
    $('#soundBtn').focus();
  }
}
$('#soundBtn').addEventListener('click', () => openDrawer(true));
$('#closeDrawer').addEventListener('click', () => openDrawer(false));
$('#backdrop').addEventListener('click', () => openDrawer(false));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#drawer').hidden) {
    openDrawer(false);
  }
});
/**
 * Toast.
 * @param {string} msg - Msg.
 */
function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 2800);
}
/**
 * Confetti.
 */
function confetti() {
  if (reduced) {
    return;
  }
  const box = document.createElement('div');
  box.className = 'confetti';
  const cols = ['#FF3D8B', '#C8F23A', '#8CDBFF', '#FFD84D', '#FFFFFF'];
  for (let i = 0; i < 46; i++) {
    const p = document.createElement('i');
    p.style.left = `${Math.random() * 100}%`;
    p.style.background = pick(cols);
    p.style.setProperty('--x', `${Math.random() * 200 - 100}px`);
    p.style.setProperty('--r', `${Math.random() * 900 - 450}deg`);
    p.style.setProperty('--d', `${1.4 + Math.random() * 1.4}s`);
    p.style.animationDelay = `${Math.random() * 0.3}s`;
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 3400);
}
/**
 * Copy text.
 * @param {*} txt - Txt.
 * @param {*} okMsg - Ok msg.
 * @param {*} fallbackEl - Fallback el.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function copyText(txt, okMsg, fallbackEl) {
  try {
    await navigator.clipboard.writeText(txt);
    toast(okMsg);
    sfx('pop');
  } catch (e) {
    if (fallbackEl) {
      const r = document.createRange();
      r.selectNodeContents(fallbackEl);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
    }
    toast('Auto-copy nahi hua, text select kar diya hai, khud copy karo');
  }
}
