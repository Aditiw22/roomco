/**
 * RoomCo - Gate pass login
 *
 * ES module. Shared helpers are imported explicitly; the only global is the RC progress bus (window.RC).
 */

import { $, $$, pick, store } from './01-core.js';
import { confetti, sfx, toast } from './03-sound-toast-confetti.js';
import { el, route } from './04-routing.js';
import { syncNames } from './06-room-court.js';
import { G, save } from './07a-progress.js';
import { pushRoom } from './07c-leaderboard.js';

/* ---------- gate pass login (local, per browser) ---------- */
const AVS = [
  ['🦁', 'Sher-dil topper'],
  ['😎', 'Back-bencher king'],
  ['🐸', 'Meme lord'],
  ['🤡', 'Class clown'],
  ['🧃', 'Juice-wala innocent'],
  ['👻', 'Ghost, attendance 12%'],
  ['🦖', 'Gym bro'],
  ['🍜', 'Maggi addict'],
];
let user = store.get('user', null),
  gAv = '😎',
  gateNew = !user,
  unlocked = false;
try {
  unlocked = sessionStorage.getItem('rc_in') === '1';
} catch (e) {}
const phash = (s) => {
  let h = 5381;
  for (const ch of s) {
    h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  }
  return h.toString(36);
};
function say(t) {
  const b = $('#guardSays');
  b.textContent = t;
  b.style.animation = 'none';
  void b.offsetWidth;
  b.style.animation = '';
}
function paintUser() {
  $('#meChip').hidden = !user;
  if (user) {
    $('#meAv').textContent = user.av;
    $('#meName').textContent = user.name;
  }
}
function showGate() {
  $('#gate').hidden = false;
  gateNew = !user;
  $('#newFields').hidden = !gateNew;
  $('#backFields').hidden = gateNew;
  $('#gateSwitch').hidden = gateNew;
  $('#gPin').value = '';
  $('#pinMeter').textContent = 'Roomie se chhupa ke rakhna 🤫';
  $('#pinMeter').className = 'pin-meter';
  $('#passStamp').classList.remove('show');
  if (!gateNew) {
    $('#backHello').textContent = `${user.av} ${user.name}, wapas aa gaye?`;
    $('#passNo').textContent = `ROOM ${String(user.room).toUpperCase()}`;
    say(`Arre ${user.name}! Itni der kahan the? Mess band hone wala hai 🏃`);
  } else {
    $('#passNo').textContent = `NO. ${Math.floor(Math.random() * 9000) + 1000}`;
    say('Bina gate pass ke andar entry nahi. Warden ka order hai 🛑');
  }
  const A = $('#avs');
  A.textContent = '';
  AVS.forEach(([e, line]) => {
    const b = el('button', 'av', e);
    b.type = 'button';
    b.setAttribute('aria-label', line);
    b.setAttribute('aria-pressed', e === gAv ? 'true' : 'false');
    b.addEventListener('click', () => {
      gAv = e;
      $$('#avs .av').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      say(`${e} ${line}? Pehchaan liya maine 😏`);
      sfx('pop');
    });
    A.appendChild(b);
  });
  setTimeout(() => {
    const f = gateNew ? $('#gName') : $('#gPin');
    if (f) {
      f.focus();
    }
  }, 60);
}
$('#gName').addEventListener('change', (e) => {
  const v = e.target.value.trim();
  if (v) {
    say(`${v}… register mein naam likh liya ✍️ Ab room number bolo.`);
  }
});
$('#gRoom').addEventListener('change', (e) => {
  const v = e.target.value.trim();
  if (v) {
    say(`Room ${v}? Wahi jahan raat 3 baje tak light jalti hai? 👀`);
  }
});
$('#gHostel').addEventListener('change', (e) => {
  const v = e.target.value.trim();
  if (v) {
    say(`${v} wale ho? Wahan ki dal famous hai… paani ke liye 😭`);
  }
});
$('#gPin').addEventListener('input', (e) => {
  const v = e.target.value.replace(/\D/g, '').slice(0, 4);
  e.target.value = v;
  const m = $('#pinMeter');
  let t,
    ok = false;
  if (v.length < 4) {
    t = `${4 - v.length} digit aur daalo`;
  } else if (!gateNew) {
    t = 'Check kar raha hoon… 🧐';
  } else if (['1234', '0000', '1111', '4321', '6969', '2580'].includes(v)) {
    t = 'Itna predictable? Mess ka menu bhi isse zyada surprising hai 💀';
  } else if (v === $('#gRoom').value.replace(/\D/g, '').slice(-4)) {
    t = 'Room number hi PIN? Roomie 2 second mein crack karega 🤦';
  } else if (/(\d)\1\1/.test(v)) {
    t = 'Thoda aur creative ho jao 🤏';
  } else {
    t = 'Strong PIN. Warden bhi nahi tod payega 💪';
    ok = true;
  }
  m.textContent = t;
  m.className = `pin-meter${v.length < 4 || !gateNew ? '' : ok ? ' ok' : ' bad'}`;
});
$('#gateForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const pin = $('#gPin').value;
  const nope = (t) => {
    say(t);
    sfx('stamp');
    const p = $('#gate .pass');
    p.classList.remove('shake');
    void p.offsetWidth;
    p.classList.add('shake');
  };
  if (gateNew) {
    const n = $('#gName').value.trim(),
      r = $('#gRoom').value.trim(),
      h = $('#gHostel').value.trim();
    if (!n || !r || !h) {
      return nope('Naam, room aur hostel teeno chahiye. Main bhi naukri karta hoon 😤');
    }
    if (!/^\d{4}$/.test(pin)) {
      return nope('PIN 4 digit ka hota hai bhai, 4 🙏');
    }
    user = { name: n, room: r, hostel: h, av: gAv, pin: phash(pin) };
    store.set('user', user);
    G.room = { name: `Room ${r.replace(/^room\s*/i, '')}`, hostel: h, set: true };
    save();
    pushRoom();
    $('#nameA').value = n;
    syncNames();
  } else if (phash(pin) !== user.pin) {
    return nope(
      pick([
        'Galat PIN. Roomie ho kya? 🤨',
        'Nahi chalega. Ek aur galti aur warden ko call 📞',
        'PIN galat hai, gate band hi rahega 🔒',
      ])
    );
  }
  $('#passStamp').classList.add('show');
  sfx('stamp');
  say('Approved ✅ Andar jao, aur jhagda mat karna!');
  setTimeout(openGate, 750);
});
function openGate() {
  const d = el('div', 'doors');
  d.append(el('i'), el('i'));
  document.body.appendChild(d);
  $('#gate').hidden = true;
  try {
    sessionStorage.setItem('rc_in', '1');
  } catch (e) {}
  void d.offsetWidth;
  d.classList.add('open');
  setTimeout(() => d.remove(), 1000);
  paintUser();
  sfx('win');
  confetti();
  toast(`Swagat hai ${user.av} ${user.name}! 🎉`);
  RC.paint();
  if (location.hash === '#me') {
    RC.renderMe();
  }
}
$('#gateSwitch').addEventListener('click', () => {
  user = null;
  store.set('user', null);
  paintUser();
  showGate();
});
$('#logoutBtn').addEventListener('click', () => {
  try {
    sessionStorage.removeItem('rc_in');
  } catch (e) {}
  sfx('stamp');
  toast('Gate pass phaad diya ✂️');
  showGate();
});
if (user) {
  $('#nameA').value = user.name;
  syncNames();
}
if (user && unlocked) {
  paintUser();
} else {
  showGate();
}

route();
