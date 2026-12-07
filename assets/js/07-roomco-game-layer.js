/**
 * RoomCo - Roomco game layer
 *
 * Part of the browser app. Scripts in this folder load in numeric order (see index.html)
 * and share one global scope, so later files can use functions declared in earlier ones.
 */

/* ---------- RoomCo game layer: XP, streaks, challenges, achievements, history, sazas, wheel, shared leaderboard ---------- */
const RC = (window.RC = {});
function dstr(off = 0) {
  const d = new Date();
  d.setDate(d.getDate() + off);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
function weekKey() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
const G = {
  xp: 0,
  weekXp: 0,
  weekKey: '',
  streak: 0,
  best: 0,
  lastPeace: '',
  c: {},
  w: {},
  claimed: [],
  ach: [],
  hist: [],
  tasks: [],
  lastCase: 0,
  room: { name: 'Room 214', hostel: 'Hostel H4' },
  ...store.get('game', {}),
};
function ensureWeek() {
  const k = weekKey();
  if (G.weekKey !== k) {
    G.weekKey = k;
    G.weekXp = 0;
    G.w = {};
    G.claimed = [];
  }
}
ensureWeek();
if (G.streak && G.lastPeace !== dstr() && G.lastPeace !== dstr(-1)) {
  G.streak = 0;
}
const save = () => store.set('game', G);
const lvl = (xp) => Math.floor(Math.sqrt(xp / 50)) + 1;
const TITLES = [
  'Fresher 🐣',
  'Wing Ka Bachcha',
  'Corridor Celebrity',
  'Mess Ka Mafia',
  'Hostel Ka Don',
  'Warden Ka Baap',
  'Campus Legend 👑',
];
const title = (l) => TITLES[Math.min(l - 1, TITLES.length - 1)];
const ACH = [
  ['first', '🩸', 'First Blood', 'Pehla case file kiya', () => (G.c.cases || 0) >= 1],
  ['critic', '🍽️', 'Mess Critic', '3 mess meals roast kiye', () => (G.c.mess || 0) >= 3],
  ['judge', '⚖️', 'Room Judge', '3 room cases nipte', () => (G.c.room || 0) >= 3],
  ['peace3', '🕊️', 'Peace Era', '3 din ki peace streak', () => G.best >= 3],
  ['peace7', '🔥', 'Week of Peace', '7 din ki streak', () => G.best >= 7],
  ['wheel', '🎡', 'Wheel of Doom', 'Pehli baar wheel ghumaya', () => (G.c.spins || 0) >= 1],
  ['appeal', '📜', 'Appeal Pro', '2 baar High Court gaye', () => (G.c.appeals || 0) >= 2],
  ['survivor', '💪', 'Saza Survivor', '5 sazas poori ki', () => (G.c.tasks || 0) >= 5],
  ['sound', '🎧', 'Sound Designer', 'Apni custom sound daali', () => (G.c.sound || 0) >= 1],
  ['leaks', '📱', 'GC Detective', '5 GC leaks padhe', () => (G.c.leaks || 0) >= 5],
  ['gavel', '🔨', 'Gavel Addict', '25 baar gavel thoka', () => (G.c.gavel || 0) >= 25],
  ['don', '👑', 'Hostel Ka Don', 'Level 5 pahunche', () => lvl(G.xp) >= 5],
];
const CH = [
  ['cases', 'File karo 3 cases', 3, 40],
  ['mess', 'Roast karo 2 mess meals', 2, 30],
  ['tasks', 'Poori karo 3 sazas', 3, 50],
  ['peace', '3 peace check-ins', 3, 40],
  ['spins', 'Wheel ghumao 1 baar', 1, 20],
];
function checkAch() {
  ACH.forEach(([id, e, n, , t]) => {
    if (!G.ach.includes(id) && t()) {
      G.ach.push(id);
      save();
      setTimeout(() => {
        toast(`🏆 Achievement unlocked: ${e} ${n}`);
        confetti();
        sfx('win');
      }, 500);
    }
  });
}
RC.bump = (k, n = 1) => {
  ensureWeek();
  G.c[k] = (G.c[k] || 0) + n;
  G.w[k] = (G.w[k] || 0) + n;
  save();
  checkAch();
};
RC.award = (xp, why) => {
  ensureWeek();
  const before = lvl(G.xp);
  G.xp += xp;
  G.weekXp += xp;
  save();
  toast(`+${xp} XP · ${why}`);
  const after = lvl(G.xp);
  if (after > before) {
    setTimeout(() => {
      confetti();
      sfx('win');
      toast(`⬆️ Level ${after}: ${title(after)}`);
    }, 800);
  }
  checkAch();
  RC.paint();
  pushRoom();
};
RC.paint = () => {
  const l = lvl(G.xp),
    lo = 50 * (l - 1) ** 2,
    hi = 50 * l ** 2,
    rk = myRank();
  $('#stLevel').textContent = l;
  $('#stTitle').textContent = title(l);
  $('#stXp').textContent = G.xp.toLocaleString('en-IN');
  $('#stBar').style.width = `${Math.min(100, ((G.xp - lo) / (hi - lo)) * 100)}%`;
  $('#stNext').textContent = `${hi - G.xp} XP to level ${l + 1}`;
  $('#stStreak').textContent = G.streak;
  $('#stTasks').textContent = G.tasks.filter((t) => t.s === 'pending' || t.s === 'failed').length;
  $('#stRank').textContent = rk ? `#${rk}` : '#–';
  $('#peaceBtn').textContent =
    G.lastPeace === dstr() ? '✅ Aaj ka check-in done' : '🕊️ Aaj jhagda nahi hua';
};
$('#peaceBtn').addEventListener('click', () => {
  if (G.lastPeace === dstr()) {
    toast('Aaj ka check-in ho gaya, kal aana 😌');
    sfx('pop');
    return;
  }
  G.streak = G.lastPeace === dstr(-1) ? G.streak + 1 : 1;
  G.best = Math.max(G.best, G.streak);
  G.lastPeace = dstr();
  RC.bump('peace');
  RC.award(10 + Math.min(G.streak, 10) * 2, `Peace streak 🔥 ${G.streak}`);
});
function addHist(type, t, v) {
  G.hist.unshift({
    type,
    t,
    v,
    d: new Date().toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    }),
  });
  G.hist = G.hist.slice(0, 60);
  save();
}
RC.onMess = (r) => {
  addHist('mess', r.headline, `${r.verdict} · ${r.score}/10`);
  RC.bump('cases');
  RC.bump('mess');
  RC.award(20, 'Mess case solved');
};
RC.onRoom = (r, appeal, stampTxt) => {
  const n = nm();
  addHist('room', `${n.a} vs ${n.b}: ${r.headline}`, stampTxt);
  if (appeal) {
    RC.bump('appeals');
    G.tasks = G.tasks.filter((t) => !(t.cid === G.lastCase && t.s === 'pending'));
  } else {
    RC.bump('cases');
  }
  RC.bump('room');
  const who = r.faultA > 55 ? n.a : r.faultA < 45 ? n.b : 'Dono';
  const cid = Date.now();
  G.lastCase = cid;
  r.sentences.forEach((s, i) =>
    G.tasks.unshift({ id: `t${cid}${i}`, cid, text: s, who, due: cid + 48 * 3600e3, s: 'pending' })
  );
  G.tasks = G.tasks.slice(0, 24);
  save();
  RC.award(appeal ? 15 : 30, appeal ? 'High Court appeal' : 'Room case solved');
  setTimeout(() => toast(`📋 ${r.sentences.length} sazas Saza Wheel tracker mein add hui`), 1200);
};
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

/* shared hostel leaderboard (db: rooms/<hostel-room>) */
let db = null,
  lbDocs = [],
  lbMode = 'week';
const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'room';
const roomId = () => slug(`${G.room.hostel}-${G.room.name}`);
function myDoc() {
  return {
    name: G.room.name,
    hostel: G.room.hostel,
    xp: G.xp,
    weekXp: G.weekXp,
    week: G.weekKey,
    streak: G.streak,
    level: lvl(G.xp),
    updated: Date.now(),
  };
}
function roomKey() {
  let key = store.get('roomKey', '');
  if (!key) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    key = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    store.set('roomKey', key);
  }
  return key;
}
let pushT = null;
let apiRooms = false;
function pushRoom() {
  clearTimeout(pushT);
  pushT = setTimeout(() => {
    if (!G.room.set) {
      return;
    }
    if (db) {
      db.collection('rooms')
        .doc(roomId())
        .set(myDoc())
        .catch(() => {});
    } else if (apiRooms) {
      fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: roomId(), key: roomKey(), ...myDoc() }),
      })
        .then((r) => {
          if (r.status === 403) {
            toast('Ye room kisi aur device se registered hai');
          }
        })
        .catch(() => {});
    }
  }, 1200);
}
function rows(mode) {
  const wk = weekKey(),
    map = new Map();
  lbDocs.forEach((d) => map.set(d.id, d));
  map.set(roomId(), { id: roomId(), ...myDoc() });
  let list = [...map.values()].map((d) => ({
    id: String(d.id),
    name: String(d.name || 'Room').slice(0, 24),
    hostel: String(d.hostel || '').slice(0, 24),
    streak: Math.max(0, Number(d.streak) || 0),
    xp: Math.max(0, Number(d.xp) || 0),
    wxp: d.week === wk ? Math.max(0, Number(d.weekXp) || 0) : 0,
  }));
  if (mode === 'mine') {
    list = list.filter((d) => d.hostel.toLowerCase() === G.room.hostel.toLowerCase());
  }
  const key = mode === 'all' ? 'xp' : 'wxp';
  list.sort((a, b) => b[key] - a[key] || b.xp - a.xp);
  return { list, key };
}
function myRank() {
  const { list } = rows('week');
  const i = list.findIndex((d) => d.id === roomId());
  return i < 0 ? 0 : i + 1;
}
RC.renderLB = () => {
  const { list, key } = rows(lbMode),
    L = $('#lbList');
  L.textContent = '';
  list.slice(0, 30).forEach((d, i) => {
    const me = d.id === roomId();
    const r = el('div', `lb-row${me ? ' me' : ''}`);
    const mid = el('div');
    mid.style.minWidth = '0';
    mid.append(el('b', null, d.name + (me ? ' (tum)' : '')), el('small', null, d.hostel));
    r.append(
      el('div', 'lb-rank', ['🥇', '🥈', '🥉'][i] || `#${i + 1}`),
      mid,
      el('small', null, `🔥 ${d.streak}`),
      el('div', 'lb-xp', `${d[key].toLocaleString('en-IN')} XP`)
    );
    L.appendChild(r);
  });
  $('#lbNote').textContent = !G.room.set
    ? 'Leaderboard pe aane ke liye "Mera Room" mein apni room ka naam save karo.'
    : !(db || apiRooms)
      ? 'Shared leaderboard is view mein offline hai, abhi sirf tumhari room dikh rahi hai.'
      : list.length < 2
        ? 'Abhi sirf tumhari room hai. Link apne wing mein bhejo, rivals yahan dikhenge 👀'
        : 'Live · har room ka XP real-time update hota hai. Weekly rank har Monday reset.';
};
$$('[data-lb]').forEach((b) =>
  b.addEventListener('click', () => {
    lbMode = b.dataset.lb;
    $$('[data-lb]').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
    RC.renderLB();
    sfx('pop');
  })
);
(window.claude && window.claude.use ? window.claude.use('db') : Promise.resolve(null))
  .catch(() => null)
  .then(async (d) => {
    if (d) {
      db = d;
      pushRoom();
      try {
        db.collection('rooms')
          .orderBy('xp', 'desc')
          .limit(100)
          .onSnapshot(
            (s) => {
              lbDocs = s.docs.map((x) => ({ ...(x.data() || {}), id: x.id }));
              RC.renderLB();
              RC.paint();
            },
            () => {}
          );
      } catch (e) {}
      return;
    }
    if (!onWeb) {
      return;
    }
    try {
      const r = await fetch('/api/rooms');
      if (!r.ok) {
        return;
      }
      const j = await r.json();
      if (!j.configured) {
        return;
      }
    } catch (e) {
      return;
    }
    apiRooms = true;
    pushRoom();
    const poll = async () => {
      try {
        const r = await fetch('/api/rooms');
        const j = await r.json();
        lbDocs = Array.isArray(j.rooms) ? j.rooms : [];
        RC.renderLB();
        RC.paint();
      } catch (e) {}
    };
    poll();
    setInterval(poll, 20000);
  });

/* Mera Room: ID card, challenges, achievements, history */
RC.renderMe = () => {
  $('#myRoom').value = G.room.name;
  $('#myHostel').value = G.room.hostel;
  const C = $('#chList');
  C.textContent = '';
  CH.forEach(([k, label, goal, rw]) => {
    const v = Math.min(goal, G.w[k] || 0),
      dn = v >= goal,
      cl = G.claimed.includes(k);
    const box = el('div', 'ch'),
      top = el('div', 'ch-top');
    top.append(el('span', null, label), el('span', null, `${v}/${goal}`));
    const bar = el('div', 'xpbar'),
      fill = el('i');
    fill.style.width = `${(v / goal) * 100}%`;
    bar.appendChild(fill);
    box.append(top, bar);
    if (dn) {
      const b = el(
        'button',
        `btn sm ${cl ? 'white' : 'lime'}`,
        cl ? '✅ Claimed' : `🎁 Claim +${rw} XP`
      );
      b.type = 'button';
      b.disabled = cl;
      if (!cl) {
        b.addEventListener('click', () => {
          G.claimed.push(k);
          save();
          RC.award(rw, `Challenge done: ${label}`);
          RC.renderMe();
        });
      }
      box.appendChild(b);
    } else {
      const s = el('small', null, `Reward: +${rw} XP`);
      s.style.fontWeight = '700';
      s.style.color = 'var(--muted)';
      box.appendChild(s);
    }
    C.appendChild(box);
  });
  const A = $('#achList');
  A.textContent = '';
  ACH.forEach(([id, e, n, d]) => {
    const on = G.ach.includes(id),
      t = el('div', `bt${on ? '' : ' locked'}`);
    t.append(el('span', 'e', e), el('b', null, n), el('small', null, on ? d : `🔒 ${d}`));
    A.appendChild(t);
  });
  $('#achCount').textContent = `${G.ach.length}/${ACH.length} unlocked`;
  const H = $('#histList');
  H.textContent = '';
  if (!G.hist.length) {
    const p = el('p', null, 'Abhi tak koi case nahi. Pehla case file karo, history yahan banegi.');
    p.style.margin = '0';
    p.style.fontWeight = '600';
    H.appendChild(p);
  }
  G.hist.forEach((h) => {
    const r = el('div', 'row'),
      l = el('span');
    l.append(el('span', `badge ${h.type}`, h.type === 'mess' ? 'MESS' : 'ROOM'), ` ${h.t}`);
    const s = el('small', null, `${h.v} · ${h.d}`);
    s.style.flexShrink = '0';
    s.style.fontWeight = '700';
    r.append(l, s);
    H.appendChild(r);
  });
};
$('#roomSetup').addEventListener('submit', (e) => {
  e.preventDefault();
  const n = $('#myRoom').value.trim(),
    h = $('#myHostel').value.trim();
  if (!n || !h) {
    toast('Room aur hostel dono bharo');
    return;
  }
  G.room = { name: n, hostel: h, set: true };
  save();
  pushRoom();
  sfx('stamp');
  toast('🪪 Room ID card save ho gaya, ab leaderboard pe ho');
  RC.paint();
});
