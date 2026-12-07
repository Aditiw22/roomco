/**
 * RoomCo - Mera Room profile
 *
 * ES module. Shared helpers are imported explicitly; the only global is the RC progress bus (window.RC).
 */

import { $ } from './01-core.js';
import { sfx, toast } from './03-sound-toast-confetti.js';
import { el } from './04-routing.js';
import { ACH, CH, G, save } from './07a-progress.js';
import { pushRoom } from './07c-leaderboard.js';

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
