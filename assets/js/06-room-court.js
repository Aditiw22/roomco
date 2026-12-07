/**
 * RoomCo - Room court
 *
 * Part of the browser app. Scripts in this folder load in numeric order (see index.html)
 * and share one global scope, so later files can use functions declared in earlier ones.
 */

/* ---------- ROOM COURT ---------- */
const crimes = [
  '💡 3AM tubelight',
  '🍜 Maggi chori',
  '😴 Kharrate',
  '❄️ AC war (16°C)',
  '🔌 Charger "bas 5 min"',
  '👕 Kapdon ka pahaad',
  '📞 2AM calls',
  '🗑️ Room = kabaadkhana',
  '⏰ 9 snooze alarm',
];
const picked = new Set(['💡 3AM tubelight', '⏰ 9 snooze alarm']);
const cc = $('#crimeChips');
crimes.forEach((c) => {
  const b = el('button', 'chip', c);
  b.type = 'button';
  b.setAttribute('aria-pressed', picked.has(c) ? 'true' : 'false');
  b.addEventListener('click', () => {
    picked.has(c) ? picked.delete(c) : picked.add(c);
    b.setAttribute('aria-pressed', picked.has(c) ? 'true' : 'false');
    sfx('pop');
  });
  cc.appendChild(b);
});
let mood = 'savage';
$$('#moodSeg button').forEach((b) =>
  b.addEventListener('click', () => {
    mood = b.dataset.mood;
    $$('#moodSeg button').forEach((x) =>
      x.setAttribute('aria-pressed', x === b ? 'true' : 'false')
    );
    sfx('pop');
  })
);
const nm = () => ({
  a: $('#nameA').value.trim() || 'Roomie A',
  b: $('#nameB').value.trim() || 'Roomie B',
});
/**
 * Sync names.
 */
function syncNames() {
  const n = nm();
  $('#labA').textContent = n.a;
  $('#labB').textContent = n.b;
  renderExp(false);
  settle();
}
$('#nameA').addEventListener('input', syncNames);
$('#nameB').addEventListener('input', syncNames);

const exps = [
  { item: 'Maggi (12 packet)', amt: 168, by: 'A' },
  { item: 'Wi-Fi recharge', amt: 399, by: 'B' },
  { item: 'Doodh + bread', amt: 96, by: 'A' },
];
/**
 * Render exp.
 * @param {*} focusLast - Focus last.
 */
function renderExp(focusLast) {
  const L = $('#expList');
  L.textContent = '';
  const n = nm();
  exps.forEach((x, i) => {
    const row = el('div', 'exp');
    const it = el('input', 'input');
    it.value = x.item;
    it.placeholder = 'Kya liya?';
    it.id = `exp-item-${i}`;
    it.setAttribute('aria-label', 'Item');
    it.addEventListener('input', () => {
      x.item = it.value;
    });
    const am = el('input', 'input');
    am.type = 'number';
    am.min = '0';
    am.inputMode = 'numeric';
    am.value = x.amt;
    am.id = `exp-amt-${i}`;
    am.setAttribute('aria-label', 'Amount in rupees');
    am.addEventListener('input', () => {
      x.amt = Math.max(0, Number(am.value) || 0);
      settle();
    });
    const sel = el('select', 'input');
    sel.id = `exp-by-${i}`;
    sel.setAttribute('aria-label', 'Paid by');
    [
      ['A', n.a],
      ['B', n.b],
    ].forEach(([v, l]) => {
      const o = el('option', null, `${l} ne diya`);
      o.value = v;
      if (x.by === v) {
        o.selected = true;
      }
      sel.appendChild(o);
    });
    sel.addEventListener('change', () => {
      x.by = sel.value;
      settle();
    });
    const del = el('button', 'icon-btn', '✕');
    del.type = 'button';
    del.setAttribute('aria-label', 'Remove expense');
    del.addEventListener('click', () => {
      exps.splice(i, 1);
      renderExp(false);
      settle();
      sfx('pop');
    });
    row.append(it, am, sel, del);
    L.appendChild(row);
  });
  if (focusLast) {
    const f = $(`#exp-item-${exps.length - 1}`);
    if (f) {
      f.focus();
    }
  }
}
$('#addExp').addEventListener('click', () => {
  exps.push({ item: '', amt: 0, by: 'A' });
  renderExp(true);
  settle();
  sfx('pop');
});
/**
 * Calc settle.
 */
function calcSettle() {
  const n = nm();
  const total = exps.reduce((s, x) => s + (Number(x.amt) || 0), 0);
  const paidA = exps.filter((x) => x.by === 'A').reduce((s, x) => s + (Number(x.amt) || 0), 0);
  const diff = paidA - total / 2;
  if (Math.abs(diff) < 1) {
    return { text: 'Hisaab barabar 🤝', amt: 0, total };
  }
  return diff > 0
    ? { text: `${n.b} → ${n.a} ko dega`, amt: diff, total }
    : { text: `${n.a} → ${n.b} ko dega`, amt: -diff, total };
}
/**
 * Settle.
 */
function settle() {
  const s = calcSettle();
  $('#settleText').textContent = `${s.text} · total ${rupee(s.total)}`;
  $('#settleAmt').textContent = rupee(s.amt);
}
renderExp(false);
settle();
(function () {
  const s = calcSettle();
  $('#rvSettleText').textContent = s.text;
  $('#rvSettleAmt').textContent = rupee(s.amt);
})();

const roomLoading = [
  'Judge dono ki chat history padh rahe hain…',
  'Gawah (padosi room) ka bayaan liya ja raha hai…',
  'CCTV footage (tumhari Insta story) check ho rahi hai…',
  'Saza decide ho rahi hai… 😈',
];
const moodText = {
  warden: 'a strict, dramatic hostel warden who loves rules and fines',
  senior: 'a chill final-year senior who settles fights with bro-logic and chai',
  savage: 'a savage Gen-Z roast judge who is brutally funny but fair',
};
/**
 * Local room.
 */
function localRoom() {
  const n = nm();
  const fa = Math.round(25 + Math.random() * 50);
  const crimeList = [...picked].map((c) => c.replace(/^\S+\s/, ''));
  const sents = [
    `${fa > 50 ? n.a : n.b} ek hafte tak room ki safai karega, roz subah.`,
    `Agla Maggi stock ${fa > 50 ? n.a : n.b} kharidega, 12 packet minimum.`,
    `Raat 1 baje ke baad lights, calls aur reels band. Violation = ₹20 fine, chai fund mein.`,
  ];
  return {
    faultA: fa,
    headline: crimeList.length ? `${crimeList[0]} case ka faisla` : 'Roommate drama ka faisla',
    ruling: `Court ne dono ki baat suni. ${fa > 50 ? n.a : n.b} zyada galat paaya gaya, par doosra bhi doodh ka dhula nahi hai. Room hostel ka hai, kisi ke baap ka nahi.`,
    sentences: sents,
    meme: pick([
      '"Bhai room hai, Instagram live nahi." 💀',
      '"Roommate nahi, room-mate-ka-dushman." 😭',
      '"Adjust karo ya Room Court mein milo." ⚖️',
    ]),
  };
}
/**
 * Clean room.
 * @param {*} r - R.
 */
function cleanRoom(r) {
  if (!r || typeof r !== 'object') {
    return null;
  }
  let fa = Number(r.faultA);
  if (!isFinite(fa)) {
    return null;
  }
  fa = Math.max(0, Math.min(100, Math.round(fa)));
  const s = Array.isArray(r.sentences) ? r.sentences.slice(0, 4).map(String) : [];
  if (!s.length) {
    return null;
  }
  return {
    faultA: fa,
    headline: String(r.headline || 'Faisla aa gaya'),
    ruling: String(r.ruling || ''),
    sentences: s,
    meme: String(r.meme || ''),
  };
}
let lastRoom = null;
/**
 * Render room.
 * @param {*} r - R.
 * @param {boolean} isAI - Is ai.
 * @param {*} appeal - Appeal.
 */
function renderRoom(r, isAI, appeal) {
  const n = nm();
  lastRoom = r;
  $('#rvEx').textContent = appeal ? 'High Court' : isAI ? 'AI verdict' : 'Offline verdict';
  $('#rvCase').textContent = `${n.a} vs ${n.b} · Verdict`;
  $('#rvHead').textContent = r.headline;
  const fa = r.faultA,
    fb = 100 - fa;
  $('#barA').style.width = `${fa}%`;
  $('#barB').style.width = `${fb}%`;
  $('#blameA').textContent = `${n.a} ${fa}% galat`;
  $('#blameB').textContent = `${n.b} ${fb}% galat`;
  $('#rvRuling').textContent = `"${r.ruling.replace(/^"|"$/g, '')}"`;
  const ol = $('#rvSent');
  ol.textContent = '';
  r.sentences.forEach((s) => ol.appendChild(el('li', null, s)));
  const s = calcSettle();
  $('#rvSettleText').textContent = s.text;
  $('#rvSettleAmt').textContent = rupee(s.amt);
  $('#rvMeme').textContent = r.meme;
  let txt, cls;
  if (fa < 45) {
    txt = `${n.a.toUpperCase()} JEETA`;
    cls = 'g';
  } else if (fa > 55) {
    txt = `${n.b.toUpperCase()} JEETA`;
    cls = '';
  } else {
    txt = 'SAMJHAUTA';
    cls = 'b';
  }
  stampIt($('#rvStamp'), txt, cls);
  confetti();
  setTimeout(() => sfx('win'), 300);
  RC.onRoom(r, appeal, txt);
}
/**
 * Run room.
 * @param {*} appeal - Appeal.
 * @returns {Promise<*>} Resolves when the work is done.
 */
async function runRoom(appeal) {
  const btns = [$('#roomGo'), $('#appealBtn')];
  btns.forEach((b) => (b.disabled = true));
  const card = $('#roomVerdict');
  card.classList.add('loading');
  let li = 0;
  $('#roomThinking').textContent = appeal
    ? 'High Court ke judge chashma pehen rahe hain… 👓'
    : roomLoading[0];
  const iv = setInterval(() => {
    li++;
    $('#roomThinking').textContent = roomLoading[li % roomLoading.length];
  }, 1400);
  if (innerWidth < 900) {
    card.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  }
  const n = nm();
  const s = calcSettle();
  const prompt = `You are the judge of "Room Court", settling a roommate fight in an Indian college hostel. Your personality: ${moodText[appeal ? 'savage' : mood]}. Write in Hinglish (Hindi in Roman script + English), Gen-Z meme tone, funny but genuinely fair. No slurs, no body-shaming, punishments must be harmless and doable (chores, buying snacks, house rules).
${appeal ? 'This is an APPEAL to the High Court after a first verdict; be extra dramatic and you may change the blame split.' : ''}
Roommate A: ${n.a}. Roommate B: ${n.b}.
Charges filed: ${[...picked].join(', ') || 'general roommate drama'}.
${n.a}'s side: """${$('#sideA').value.trim().slice(0, 600)}"""
${n.b}'s side: """${$('#sideB').value.trim().slice(0, 600)}"""
Shared expense status (already calculated, do not change numbers): ${s.text}, ${rupee(s.amt)}.
Reply with only JSON: {"faultA": integer 0-100 (how much ${n.a} is at fault; ${n.b} gets the rest), "headline": string (max 8 words), "ruling": string (max 45 words, address both by name), "sentences": [3 strings, each a specific funny-but-doable punishment or house rule naming who must do it, max 18 words], "meme": string (one savage one-liner, max 12 words, may end with one emoji)}`;
  const r = cleanRoom(await askJudge(prompt, { fresh: true }));
  clearInterval(iv);
  card.classList.remove('loading');
  btns.forEach((b) => (b.disabled = false));
  renderRoom(r || localRoom(), !!r, appeal);
}
$('#roomForm').addEventListener('submit', (e) => {
  e.preventDefault();
  sfx('thud');
  runRoom(false);
});
$('#appealBtn').addEventListener('click', () => {
  sfx('thud');
  runRoom(true);
});
$('#copyVerdict').addEventListener('click', () => {
  const n = nm();
  const items = $$('#rvSent li')
    .map((li, i) => `${i + 1}. ${li.textContent}`)
    .join('\n');
  const txt = `⚖️ ROOM COURT VERDICT\n${n.a} vs ${n.b}\n\n${$('#rvStamp').textContent} · ${$('#blameA').textContent} / ${$('#blameB').textContent}\n${$('#rvRuling').textContent}\n\nSaza:\n${items}\n\n💸 ${$('#rvSettleText').textContent}: ${$('#rvSettleAmt').textContent}\n${$('#rvMeme').textContent}`;
  copyText(txt, 'Verdict copy ho gaya, hostel group pe daalo 📲', $('#rvRuling'));
});
$('#roomShame').addEventListener('click', () => {
  const n = nm();
  addDocket({
    type: 'room',
    head: `${n.a} vs ${n.b}: ${$('#rvHead').textContent}`,
    verdict: `${$('#rvStamp').textContent} · ${$('#blameA').textContent.replace(
      `${n.a} `,
      ''
    )} / ${$('#blameB').textContent.replace(`${n.b} `, '')}`,
    detail: $('#rvMeme').textContent,
  });
});
