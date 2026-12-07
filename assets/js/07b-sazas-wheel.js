/**
 * RoomCo - Saza tracker and wheel
 *
 * ES module. Shared helpers are imported explicitly; the only global is the RC progress bus (window.RC).
 */

import { $, reduced } from './01-core.js';
import { confetti, sfx, toast } from './03-sound-toast-confetti.js';
import { el } from './04-routing.js';
import { G, save } from './07a-progress.js';

/* sazas (tasks from Room Court verdicts) */
let failTarget = null;
function fmtLeft(ms) {
  if (ms <= 0) {
    return 'Deadline khatam';
  }
  const h = Math.floor(ms / 36e5),
    m = Math.floor((ms % 36e5) / 6e4);
  return `${h}h ${m}m bache`;
}
/**
 * Mark overdue pending tasks as failed.
 * @param {number} now - Current time in ms.
 * @returns {boolean} True when something changed.
 */
function rcExpireTasks(now) {
  let changed = false;
  G.tasks.forEach((t) => {
    if (t.s === 'pending' && t.due < now) {
      t.s = 'failed';
      changed = true;
    }
  });
  return changed;
}

/**
 * Empty state for the task list.
 * @param {HTMLElement} L - List element.
 */
function rcEmptyTasks(L) {
  const p = el(
    'p',
    null,
    'Abhi koi saza pending nahi. Room Court mein case file karo, judge ki saza yahan 48 ghante ke timer ke saath aayegi.'
  );
  p.style.fontWeight = '600';
  p.style.margin = '0';
  const a = el('a', 'btn lime sm', '🛏️ Room Court jao');
  a.href = '#room';
  L.append(p, a);
}

/**
 * Finish a task and reward it.
 * @param {Object} t - Task.
 */
function rcCompleteTask(t) {
  t.s = 'done';
  save();
  sfx('win');
  RC.bump('tasks');
  RC.award(25, 'Saza poori ki 💪');
  RC.renderTasks();
}

/**
 * Report a skipped task.
 * @param {Object} t - Task.
 */
function rcSkipTask(t) {
  t.s = 'failed';
  save();
  sfx('stamp');
  toast(`${t.who} ne saza skip ki 🚩 Wheel ka time`);
  RC.renderTasks();
}

/**
 * Checkbox for one task.
 * @param {Object} t - Task.
 * @returns {HTMLElement} Checkbox.
 */
function rcTaskCheckbox(t) {
  const cb = el('input');
  cb.type = 'checkbox';
  cb.id = `task-${t.id}`;
  cb.checked = t.s === 'done';
  cb.disabled = t.s !== 'pending';
  cb.setAttribute('aria-label', `Saza poori hui: ${t.text}`);
  cb.addEventListener('change', () => {
    if (cb.checked) {
      rcCompleteTask(t);
    }
  });
  return cb;
}

/**
 * Status line and buttons for one task.
 * @param {Object} t - Task.
 * @param {number} now - Current time in ms.
 * @returns {HTMLElement} Meta element.
 */
function rcTaskMeta(t, now) {
  const meta = el('div', 'meta');
  meta.append(el('span', 'badge room', String(t.who).toUpperCase()));
  if (t.s === 'pending') {
    meta.append(el('span', null, `⏳ ${fmtLeft(t.due - now)}`));
    const f = el('button', 'btn white', '🚩 Skip report karo');
    f.type = 'button';
    f.addEventListener('click', () => rcSkipTask(t));
    meta.append(f);
  }
  if (t.s === 'failed') {
    meta.append(el('span', null, '💀 Saza fail'));
    const s = el('button', 'btn', '🎡 Wheel ghumao');
    s.type = 'button';
    s.addEventListener('click', () => {
      failTarget = t.id;
      spin();
    });
    meta.append(s);
  }
  if (t.s === 'done') {
    meta.append(el('span', null, '✅ Poori hui'));
  }
  if (t.s === 'punished') {
    meta.append(el('span', null, `🎡 Nayi saza: ${t.pun}`));
  }
  return meta;
}

/**
 * One task row.
 * @param {Object} t - Task.
 * @param {number} now - Current time in ms.
 * @returns {HTMLElement} Row.
 */
function rcTaskRow(t, now) {
  const row = el('div', `task ${t.s}`);
  const body = el('div');
  body.append(el('p', null, t.text), rcTaskMeta(t, now));
  row.append(rcTaskCheckbox(t), body);
  return row;
}

RC.renderTasks = () => {
  const now = Date.now();
  if (rcExpireTasks(now)) {
    save();
  }
  const L = $('#taskList');
  L.textContent = '';
  const open = G.tasks.filter((t) => t.s === 'pending' || t.s === 'failed').length;
  $('#taskCount').textContent = `${open} pending · ${G.tasks.length} total`;
  if (!G.tasks.length) {
    rcEmptyTasks(L);
    RC.paint();
    return;
  }
  const order = { failed: 0, pending: 1, done: 2, punished: 3 };
  G.tasks
    .slice()
    .sort((a, b) => order[a.s] - order[b.s])
    .forEach((t) => L.appendChild(rcTaskRow(t, now)));
  RC.paint();
};
setInterval(() => {
  if (location.hash === '#wheel' && !spinning) {
    RC.renderTasks();
  }
}, 60000);

/* punishment wheel */
const PUN = [
  ['Maggi duty', '1 hafta roomie ko raat 12 baje Maggi bana ke do 🍜'],
  ['Toxic story', '24 ghante Insta story: "main toxic roommate hoon" 📸'],
  ['Cringe reel', 'Corridor mein cringe reel dance, poore wing ke saamne 💃'],
  ['Chai party', 'Poore wing ko chai + samosa party, tumhare kharche pe ☕'],
  ['Clown DP', '3 din tak roomie ki chuni hui pic tumhari DP 🤡'],
  ['Sorry VN', 'Wing GC mein 30 sec ka emotional sorry voice note 🎙️'],
  ['Laundry slave', '1 hafta roomie ke kapde fold karo 👕'],
  ['No-skip playlist', 'Poora din roomie ki playlist, skip allowed nahi 🎧'],
];
const COLS = ['#FF3D8B', '#C8F23A', '#8CDBFF', '#FFD84D'];
RC.angle = 0;
let spinning = false;
RC.drawWheel = (a) => {
  const c = $('#wheel'),
    x = c.getContext('2d'),
    W = c.width,
    R = W / 2 - 12,
    n = PUN.length,
    seg = (2 * Math.PI) / n;
  x.clearRect(0, 0, W, W);
  x.save();
  x.translate(W / 2, W / 2);
  x.rotate(a);
  x.strokeStyle = '#1A1433';
  for (let i = 0; i < n; i++) {
    x.beginPath();
    x.moveTo(0, 0);
    x.arc(0, 0, R, i * seg, (i + 1) * seg);
    x.closePath();
    x.fillStyle = COLS[i % 4];
    x.fill();
    x.lineWidth = 6;
    x.stroke();
    x.save();
    x.rotate(i * seg + seg / 2);
    x.textAlign = 'right';
    x.textBaseline = 'middle';
    x.fillStyle = '#1A1433';
    x.font = '800 30px "Bricolage Grotesque","Arial Black",sans-serif';
    x.fillText(PUN[i][0], R - 28, 0);
    x.restore();
  }
  x.beginPath();
  x.arc(0, 0, R, 0, 2 * Math.PI);
  x.lineWidth = 12;
  x.stroke();
  x.restore();
};
function spin() {
  if (spinning) {
    return;
  }
  spinning = true;
  $('#spinBtn').disabled = true;
  $('#wheelResult').hidden = true;
  if (location.hash !== '#wheel') {
    location.hash = '#wheel';
  }
  const n = PUN.length,
    seg = (2 * Math.PI) / n,
    idx = Math.floor(Math.random() * n),
    start = RC.angle;
  let target = -Math.PI / 2 - (idx * seg + seg / 2);
  while (target < start + 12 * Math.PI) {
    target += 2 * Math.PI;
  }
  const dur = reduced ? 300 : 4200,
    t0 = performance.now();
  let last = -1;
  (function f(t) {
    const k = Math.min(1, (t - t0) / dur),
      e = 1 - Math.pow(1 - k, 4);
    RC.angle = start + (target - start) * e;
    RC.drawWheel(RC.angle);
    const s = Math.floor(
      ((((-Math.PI / 2 - RC.angle) % (2 * Math.PI)) + 4 * Math.PI) % (2 * Math.PI)) / seg
    );
    if (s !== last) {
      last = s;
      sfx('tick');
    }
    if (k < 1) {
      requestAnimationFrame(f);
    } else {
      landed(idx);
    }
  })(t0);
}
function landed(idx) {
  spinning = false;
  $('#spinBtn').disabled = false;
  const p = PUN[idx];
  let forWho = 'Saza mili 😈';
  const t = failTarget && G.tasks.find((x) => x.id === failTarget);
  if (t) {
    t.s = 'punished';
    t.pun = p[0];
    forWho = `${t.who} ki nayi saza 😈`;
    if (G.streak) {
      G.streak = 0;
      setTimeout(() => toast('Saza skip = peace streak toot gaya 💔'), 1600);
    }
  }
  failTarget = null;
  $('#wrFor').textContent = forWho;
  $('#wrText').textContent = p[1];
  $('#wheelResult').hidden = false;
  sfx('stamp');
  confetti();
  save();
  RC.bump('spins');
  RC.award(10, 'Wheel ghumaya 🎡');
  RC.renderTasks();
}
$('#spinBtn').addEventListener('click', () => spin());
