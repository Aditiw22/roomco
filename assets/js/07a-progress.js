/**
 * RoomCo - XP, streaks and achievements
 *
 * ES module. Shared helpers are imported explicitly; the only global is the RC progress bus (window.RC).
 */

import { $, store } from './01-core.js';
import { confetti, sfx, toast } from './03-sound-toast-confetti.js';
import { nm } from './06-room-court.js';

/* ---------- RoomCo game layer: XP, streaks, challenges, achievements, history, sazas, wheel, shared leaderboard ---------- */
const RC = (window.RC = {});
function dstr(off = 0) {
  const d = new Date();
  d.setDate(d.getDate() + off);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
export function weekKey() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
export const G = {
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
export const save = () => store.set('game', G);
export const lvl = (xp) => Math.floor(Math.sqrt(xp / 50)) + 1;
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
export const ACH = [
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
export const CH = [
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
  RC.pushRoom();
};
RC.paint = () => {
  const l = lvl(G.xp),
    lo = 50 * (l - 1) ** 2,
    hi = 50 * l ** 2,
    rk = RC.myRank();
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
