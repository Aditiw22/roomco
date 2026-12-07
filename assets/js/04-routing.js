/**
 * RoomCo - Routing
 *
 * Part of the browser app. Scripts in this folder load in numeric order (see index.html)
 * and share one global scope, so later files can use functions declared in earlier ones.
 */

/* ---------- routing ---------- */
const views = ['home', 'mess', 'room', 'wheel', 'ranks', 'me'];
/**
 * Route.
 */
function route() {
  let h = (location.hash || '#home').slice(1);
  if (h === 'docket') {
    h = 'ranks';
  }
  const v = views.includes(h) ? h : 'home';
  $$('.view').forEach((s) => s.classList.toggle('show', s.id === `view-${v}`));
  $$('.tab').forEach((t) => t.toggleAttribute('aria-current', false));
  const cur = $(`.tab[data-tab="${v}"]`);
  if (cur) {
    cur.setAttribute('aria-current', 'page');
    cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  if (v === 'ranks') {
    renderDocket();
    RC.renderLB();
  }
  if (v === 'home') {
    renderMini();
    RC.paint();
  }
  if (v === 'wheel') {
    RC.renderTasks();
    RC.drawWheel(RC.angle);
  }
  if (v === 'me') {
    RC.renderMe();
  }
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}
addEventListener('hashchange', route);

/* ---------- hero: stickers + gavel ---------- */
$$('.sticker').forEach((el) => {
  let sx,
    sy,
    ox,
    oy,
    drag = false;
  el.addEventListener('pointerdown', (e) => {
    drag = true;
    el.setPointerCapture(e.pointerId);
    sx = e.clientX;
    sy = e.clientY;
    ox = el.offsetLeft;
    oy = el.offsetTop;
    el.classList.add('grab');
    sfx('pop');
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag) {
      return;
    }
    const p = el.parentElement.getBoundingClientRect();
    const nx = Math.max(0, Math.min(p.width - el.offsetWidth, ox + e.clientX - sx)),
      ny = Math.max(0, Math.min(p.height - el.offsetHeight, oy + e.clientY - sy));
    el.style.left = `${nx}px`;
    el.style.top = `${ny}px`;
  });
  const end = () => {
    drag = false;
    el.classList.remove('grab');
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
});
let bangs = 0;
const orderLines = [
  'Order! 🔨',
  'Order! Order! 🔨🔨',
  'Silence in the mess!',
  'Warden aa jayega bhai',
  'Objection sustained 😤',
  'Court ki izzat karo',
  'Haath dukh jayega 😭',
];
$('#gavel').addEventListener('click', () => {
  bangs++;
  const g = $('#gavel');
  g.classList.remove('bang');
  void g.offsetWidth;
  g.classList.add('bang');
  sfx('thud');
  $('.hero').classList.remove('shake');
  void $('.hero').offsetWidth;
  $('.hero').classList.add('shake');
  $('#orderCount').textContent =
    `${orderLines[Math.min(bangs - 1, orderLines.length - 1)]}  ×${bangs}`;
  if (bangs % 10 === 0) {
    confetti();
    sfx('win');
    toast(`${bangs} baar gavel?! Tum judge banne layak ho 👨‍⚖️`);
  }
  RC.bump('gavel');
});

/* ---------- ticker + memes ---------- */
const heads = [
  'Room 214 mein AC 16°C pe, case pending',
  'Mess mein paneer dekha gaya, students shocked',
  'Wi-Fi phir gaya, poora hostel terrace pe',
  'Aman ne Maggi chori kabool ki, saza: 2 packet wapas',
  'Sunday rajma ne mess ki izzat bachayi',
  'Laundry ka pahaad ab Mount Everest se uncha',
  'Roommate ne charger "bas 5 min" ke liye liya, 3 din ho gaye',
];
const tk = $('#ticker');
[...heads, ...heads].forEach((h) => {
  const s = document.createElement('span');
  const b = document.createElement('b');
  b.textContent = 'BREAKING';
  s.append(b, h);
  tk.appendChild(s);
});
/* GC leaks: fake hostel group-chat screenshots that type themselves out */
const leaks = [
  {
    t: 'Wing 3 Official',
    av: '🚪',
    m: [
      ['Aman', 'kisi ke paas extra Maggi hai?'],
      ['Rahul', 'nahi bhai'],
      ['Aman', 'toh mere drawer se 4 packet kaun le gaya 🤨'],
      ['Rahul', 'seen ✓✓'],
      ['You', 'Room Court mein milte hain ⚖️', 'r'],
    ],
  },
  {
    t: 'Room 214 🛏️',
    av: '💡',
    m: [
      ['Roomie', 'bhai light band kar de'],
      ['You', '2 min', 'r'],
      ['Roomie', 'ye tune 1:15 pe bola tha'],
      ['You', 'abhi 2:58 hua hai, 2 min hi toh hue', 'r'],
      ['Roomie', 'wheel ghumega aaj 🎡'],
    ],
  },
  {
    t: 'Mess Committee 🍛',
    av: '🥣',
    m: [
      ['Mess Bhaiya', 'kal special hai'],
      ['You', 'kya special?', 'r'],
      ['Mess Bhaiya', 'dal'],
      ['You', 'roz dal hi toh hoti hai', 'r'],
      ['Mess Bhaiya', 'kal garam hogi 🔥'],
    ],
  },
  {
    t: 'Hisaab Kitaab 💸',
    av: '💸',
    m: [
      ['You', 'bhai ₹340 baaki hai Wi-Fi ka', 'r'],
      ['Roomie', 'haan kal pakka'],
      ['You', 'ye tune 14 Oct ko bhi bola tha', 'r'],
      ['Roomie', 'maine kal pakka bola tha, date nahi boli 🧠'],
    ],
  },
  {
    t: 'Hostel Fam 🏠',
    av: '🎂',
    m: [
      ['Senior', 'aaj raat 12 baje terrace pe'],
      ['You', 'kya hai bhaiya?', 'r'],
      ['Senior', 'bday hai kisi ka'],
      ['You', 'kiska?', 'r'],
      ['Senior', 'pata nahi, cake dekh ke bataunga 🎂'],
    ],
  },
  {
    t: 'Laundry Updates 👕',
    av: '👕',
    m: [
      ['You', 'mere 3 t-shirt kisne pehne?', 'r'],
      ['Roomie', 'kaunsi wali'],
      ['You', 'jo tune abhi pehni hai', 'r'],
      ['Roomie', 'ye toh mujhe gift mili thi'],
      ['You', 'mere naam ke stitch ke saath?? 💀', 'r'],
    ],
  },
];
let li = -1,
  gcRun = 0;
/**
 * Play leak.
 */
function playLeak() {
  li = (li + 1) % leaks.length;
  const L = leaks[li],
    run = ++gcRun,
    scr = $('#gcScreen');
  scr.textContent = '';
  $('#gcTitle').textContent = L.t;
  $('#gcAv').textContent = L.av;
  $('#gcSub').textContent = `GC leak #${li + 1} · ${20 + li * 7} members`;
  $$('.gc-reacts .react span').forEach(
    (s) => (s.textContent = String(Math.floor(Math.random() * 40) + 3))
  );
  let i = 0;
  (function next() {
    if (run !== gcRun || i >= L.m.length) {
      return;
    }
    const [who, txt, side] = L.m[i++];
    const ty = el('div', 'typing');
    ty.innerHTML = '<i></i><i></i><i></i>';
    if (side === 'r') {
      ty.style.alignSelf = 'flex-end';
    }
    scr.appendChild(ty);
    setTimeout(
      () => {
        if (run !== gcRun) {
          return;
        }
        ty.remove();
        const m = el('div', `msg ${side || 'l'}`);
        if (side !== 'r') {
          m.appendChild(el('small', null, who));
        }
        m.append(txt);
        scr.appendChild(m);
        sfx('tick');
        setTimeout(next, reduced ? 0 : 420);
      },
      reduced ? 0 : 650
    );
  })();
}
$('#gcNext').addEventListener('click', () => {
  sfx('pop');
  playLeak();
  if (window.RC) {
    RC.bump('leaks');
  }
});
$$('.gc-reacts .react').forEach((b) =>
  b.addEventListener('click', () => {
    const s = b.querySelector('span');
    s.textContent = String(Number(s.textContent) + 1);
    sfx('pop');
    const r = b.getBoundingClientRect(),
      f = el('span', 'floaty', b.dataset.r);
    f.style.left = `${r.left + r.width / 2 - 14}px`;
    f.style.top = `${r.top - 10}px`;
    document.body.appendChild(f);
    setTimeout(() => f.remove(), 1000);
  })
);
playLeak();

/* ---------- docket store ---------- */
const seed = [
  {
    id: 'e1',
    type: 'mess',
    head: 'Paneer curry mein paneer missing',
    verdict: 'GUILTY · 1.8/10',
    detail: '"Paneer ka sirf naam hai, kaam gravy ne kiya."',
    date: 'Example',
    react: { skull: 41, sob: 18, fire: 6 },
    ex: true,
  },
  {
    id: 'e2',
    type: 'room',
    head: 'Room 214: AC 16°C ki jung',
    verdict: 'Samjhauta · 50/50',
    detail: '"AC 24°C pe, kambal dono ka, jhagda khatam."',
    date: 'Example',
    react: { skull: 12, sob: 9, fire: 22 },
    ex: true,
  },
  {
    id: 'e3',
    type: 'mess',
    head: 'Sunday rajma chawal',
    verdict: 'INNOCENT · 8.4/10',
    detail: '"Mess ne aaj sabit kiya ki bhagwan hai."',
    date: 'Example',
    react: { skull: 2, sob: 4, fire: 57 },
    ex: true,
  },
];
const docket = store.get('docket', null) || seed.slice();
/**
 * Save docket.
 */
function saveDocket() {
  store.set('docket', docket);
}
/**
 * Add docket.
 * @param {Object} item - Item.
 */
function addDocket(item) {
  docket.unshift({
    id: `c${Date.now()}`,
    date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
    react: { skull: 0, sob: 0, fire: 0 },
    ...item,
  });
  saveDocket();
  toast('Wall of Shame pe chipka diya 💀');
  sfx('stamp');
  RC.award(5, 'Wall of Shame post');
}
let filter = 'all';
$$('#filters .chip').forEach((b) =>
  b.addEventListener('click', () => {
    filter = b.dataset.f;
    $$('#filters .chip').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
    renderDocket();
    sfx('pop');
  })
);
/**
 * El.
 * @param {*} tag - Tag.
 * @param {*} cls - Cls.
 * @param {*} txt - Txt.
 */
function el(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) {
    e.className = cls;
  }
  if (txt != null) {
    e.textContent = txt;
  }
  return e;
}
/**
 * Render docket.
 */
function renderDocket() {
  const g = $('#docketGrid');
  g.textContent = '';
  const list = docket.filter((d) => filter === 'all' || d.type === filter);
  if (!list.length) {
    const c = el('div', 'card empty');
    c.append(
      el('div', 'v-head', 'Court khaali hai 🏟️'),
      el('p', null, 'Pehla case file karo, record yahan aayega.')
    );
    g.appendChild(c);
    return;
  }
  list.forEach((d) => {
    const c = el('article', 'card d-card');
    const meta = el('div', 'd-meta');
    meta.append(
      el('span', `badge ${d.type}`, d.type === 'mess' ? 'MESS' : 'ROOM'),
      el('span', null, d.ex ? 'Example case' : d.date)
    );
    const reacts = el('div', 'reacts');
    [
      ['skull', '💀'],
      ['sob', '😭'],
      ['fire', '🔥'],
    ].forEach(([k, emo]) => {
      const b = el('button', 'react');
      b.type = 'button';
      b.setAttribute('aria-label', `${k} reaction`);
      const n = el('span', null, String(d.react[k] || 0));
      b.append(emo, n);
      b.addEventListener('click', () => {
        d.react[k] = (d.react[k] || 0) + 1;
        n.textContent = d.react[k];
        b.classList.remove('pop');
        void b.offsetWidth;
        b.classList.add('pop');
        saveDocket();
        sfx('pop');
      });
      reacts.appendChild(b);
    });
    c.append(
      meta,
      el('h3', null, d.head),
      el('div', 'label', d.verdict),
      el('p', null, d.detail),
      reacts
    );
    g.appendChild(c);
  });
}
/**
 * Render mini.
 */
function renderMini() {
  const m = $('#docketMini');
  m.textContent = '';
  docket.slice(0, 4).forEach((d) => {
    const r = el('div', 'row');
    const v = (d.verdict || '').split('·')[0].trim();
    const b = el('span', `badge ${d.type}`, v || d.type);
    r.append(el('span', null, d.head), b);
    m.appendChild(r);
  });
}
