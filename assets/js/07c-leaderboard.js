/**
 * RoomCo - Shared leaderboard
 *
 * ES module. Shared helpers are imported explicitly; the only global is the RC progress bus (window.RC).
 */

import { $, $$, store } from './01-core.js';
import { onWeb } from './02-ai-judge.js';
import { sfx, toast } from './03-sound-toast-confetti.js';
import { el } from './04-routing.js';
import { G, lvl, weekKey } from './07a-progress.js';

// 07a reaches these through the RC bus so the two files do not import each other.
RC.pushRoom = pushRoom;
RC.myRank = myRank;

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
export function pushRoom() {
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
