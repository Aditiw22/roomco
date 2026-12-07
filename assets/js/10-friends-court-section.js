/* Friends Court (online): login, add friends, file case, friend replies, AI verdict, saza, High Court appeal. */
(() => {
  const SK = 'roomco_fc_session';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) =>
    String(s === null || s === undefined ? '' : s).replace(
      /[&<>"]/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]
    );
  const clamp = (n) => Math.max(0, Math.min(100, Math.round(+n || 50)));
  const CATS = [
    ['🔊', 'Noise'],
    ['💸', 'Paise'],
    ['🍜', 'Khaana'],
    ['👕', 'Cheez udhaari'],
    ['👻', 'Ghosting'],
    ['🧹', 'Safai'],
    ['🎮', 'Wifi/Gaming'],
  ];
  const MOODS = [
    ['warden', '👮 Strict Warden'],
    ['senior', '😎 Chill Senior'],
    ['savage', '🔥 Savage'],
  ];
  let sess = null,
    data = { friends: [], cases: [] },
    ui = { cat: 'Noise', mood: 'savage', sel: '' },
    sec;
  try {
    sess = JSON.parse(localStorage.getItem(SK));
  } catch {}

  const CSS = `
#view-friends .fc-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:24px;align-items:start}
@media(max-width:860px){#view-friends .fc-grid{grid-template-columns:1fr}}
#view-friends .fc-box{display:flex;flex-direction:column;gap:14px}
#view-friends .fc-top{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:18px;font-weight:800}
#view-friends .fc-row{display:flex;gap:8px}#view-friends .fc-row .input{flex:1;min-width:0}
#view-friends .fc-bar{display:flex;height:18px;border-radius:99px;overflow:hidden;border:2px solid var(--ink,#1a1433)}
#view-friends .fc-bar i{display:block}
#view-friends .fc-a{background:var(--lime,#c8f23a)}#view-friends .fc-b{background:var(--pink,#ff3d8b)}
#view-friends .fc-lab{display:flex;justify-content:space-between;font-weight:800;margin-top:6px}
#view-friends .fc-stamp{align-self:flex-start;font:800 20px 'Bricolage Grotesque',sans-serif;border:3px solid var(--pink,#ff3d8b);color:var(--pink,#ff3d8b);padding:2px 12px;border-radius:8px;transform:rotate(-3deg)}
#view-friends .fc-stamp.hc{border-color:var(--ink,#1a1433);color:var(--ink,#1a1433);background:var(--sun,#ffd23f)}
#view-friends .fc-why{font-size:13px;font-weight:700;color:var(--muted,#6b6785)}
#view-friends .fc-err{font-weight:800;color:#c0262d}
#view-friends .fc-side{padding:10px 12px;border-left:4px solid var(--ink,#1a1433);background:rgba(120,120,160,.12);border-radius:8px;font-weight:600}
#view-friends .fc-hc{border:3px dashed var(--ink,#1a1433);border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px;background:rgba(255,210,63,.18)}
#view-friends .fc-shake{animation:fcshake .5s}
@keyframes fcshake{25%{transform:translateX(-6px) rotate(-1deg)}75%{transform:translateX(6px) rotate(1deg)}}
@media(prefers-reduced-motion:reduce){#view-friends *{animation:none!important}}`;

  /**
   * Api.
   * @param {Object} options - Options object.
   * @returns {Promise<*>} Resolves when the work is done.
   */
  async function api(action, extra = {}) {
    const r = await fetch('/api/fcourt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...(sess || {}), ...extra }),
    });
    let j;
    try {
      j = await r.json();
    } catch {
      throw new Error(`Server error (HTTP ${r.status}). Vercel logs dekho.`);
    }
    if (j.auth) {
      sess = null;
      localStorage.removeItem(SK);
      shell();
    }
    if (j.error) {
      throw new Error(j.error);
    }
    return j;
  }
  const setMsg = (t, ok) => {
    const m = $('#fcMsg');
    if (m) {
      m.className = ok ? 'fc-why' : 'fc-err';
      m.textContent = t || '';
    }
  };
  const bar = (A, a, b) =>
    `<div class="fc-bar" role="img" aria-label="@${esc(a)} ${A}%, @${esc(b)} ${100 - A}%"><i class="fc-a" style="width:${A}%"></i><i class="fc-b" style="width:${100 - A}%"></i></div><div class="fc-lab"><span>@${esc(a)} ${A}%</span><span>@${esc(b)} ${100 - A}%</span></div>`;
  const list = (s) =>
    `<ol class="sentences">${(s || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`;

  /**
   * Shell.
   */
  function shell() {
    if (!sess) {
      sec.querySelector('#fcApp').innerHTML =
        `<div class="card panel fc-box" style="max-width:460px"><h2 class="section-title">Court mein entry 🎟️</h2>
<p class="fc-why">Username + 4 digit PIN. Dost ko bhi yahan account banana padega taaki tum uspe case kar sako.</p>
<div class="field"><label class="label" for="fcU">Username</label><input class="input" id="fcU" maxlength="16" placeholder="e.g. aditya" autocomplete="username"></div>
<div class="field"><label class="label" for="fcP">PIN (4 digit)</label><input class="input" id="fcP" type="password" inputmode="numeric" maxlength="4" placeholder="••••" autocomplete="current-password"></div>
<div class="fc-row"><button class="btn" data-act="login">🚪 Login</button><button class="btn lime" data-act="signup">✨ Naya account</button></div><div id="fcMsg" class="fc-err"></div></div>`;
      return;
    }
    sec.querySelector('#fcApp').innerHTML =
      `<div class="fc-top"><span>@${esc(sess.name)}</span><span><button class="btn white sm" data-act="refresh">🔄 Refresh</button> <button class="btn white sm" data-act="logout">Sign out</button></span></div>
<div class="fc-grid"><div class="fc-box">
<div class="card panel fc-box"><h2 class="section-title">Dost add karo 👥</h2><div class="fc-row"><input class="input" id="fcAdd" maxlength="16" placeholder="friend ka username"><button class="btn sky sm" data-act="addf">＋ Add</button></div><div class="chips" id="fcFr"></div></div>
<div class="card panel fc-box"><h2 class="section-title">Dost pe case karo ⚖️</h2>
<div class="field"><span class="label">1 · Kispe case?</span><div class="chips" id="fcSel"></div></div>
<div class="field"><span class="label">2 · Jurm</span><div class="chips" id="fcCats">${CATS.map(([e, n]) => `<button type="button" class="chip" data-act="cat" data-v="${n}" aria-pressed="${n === ui.cat}">${e} ${n}</button>`).join('')}</div></div>
<div class="field"><label class="label" for="fcSide">3 · Teri side</label><textarea class="textarea" id="fcSide" placeholder="Kya kiya usne?"></textarea></div>
<div class="field"><span class="label">Judge ka mood</span><div class="seg" id="fcMoods">${MOODS.map(([k, n]) => `<button type="button" data-act="mood" data-v="${k}" aria-pressed="${k === ui.mood}">${n}</button>`).join('')}</div></div>
<button class="btn" data-act="file">🔨 Case file karo</button><div id="fcMsg" class="fc-err"></div></div></div>
<div class="fc-box" id="fcCases"></div></div>`;
    paint();
  }

  /**
   * Paint.
   */
  function paint() {
    if (!sess) {
      return;
    }
    const fr = $('#fcFr'),
      sel = $('#fcSel'),
      cs = $('#fcCases');
    if (fr) {
      fr.innerHTML = data.friends.length
        ? data.friends.map((f) => `<span class="chip">@${esc(f)}</span>`).join('')
        : '<span class="fc-why">Abhi koi dost nahi. Upar username daalke add karo.</span>';
    }
    if (sel) {
      sel.innerHTML = data.friends.length
        ? data.friends
            .map(
              (f) =>
                `<button type="button" class="chip pk" data-act="pick" data-v="${esc(f)}" aria-pressed="${f === ui.sel}">@${esc(f)}</button>`
            )
            .join('')
        : '<span class="fc-why">Pehle dost add karo.</span>';
    }
    if (cs) {
      const ae = document.activeElement;
      if (ae && ae.tagName === 'TEXTAREA' && cs.contains(ae)) {
        return;
      } // don't wipe what is being typed
      cs.innerHTML = data.cases.length
        ? data.cases.map(caseHTML).join('')
        : '<div class="card panel"><p class="fc-why">Koi case nahi. Sab dost abhi shaant hain 🕊️ Ek case file karke dekho.</p></div>';
    }
  }

  /**
   * Case html.
   * @param {*} c - C.
   */
  function caseHTML(c) {
    const me = sess.name,
      v = c.verdict,
      ap = c.appeal;
    let h = `<div class="card panel fc-box" id="case-${c.id}"><div class="v-head">@${esc(c.a)} vs @${esc(c.b)} · ${esc(c.cat)}</div>
<div class="fc-side"><b>@${esc(c.a)}:</b> ${esc(c.sideA)}</div>${c.sideB ? `<div class="fc-side"><b>@${esc(c.b)}:</b> ${esc(c.sideB)}</div>` : ''}`;
    if (c.status === 'waiting') {
      h +=
        me === c.b
          ? `<textarea class="textarea" id="rp-${c.id}" placeholder="@${esc(c.a)} ne tumpe case kiya hai. Apni side batao…"></textarea><button class="btn sun sm" data-act="reply" data-id="${c.id}">🗣️ Jawab do, judge ko bulao</button>`
          : `<p class="fc-why">@${esc(c.b)} ke jawab ka intezaar hai…</p><button class="btn white sm" data-act="force" data-id="${c.id}">⚡ Bina jawab ke faisla (ex-parte)</button>`;
    } else if (v) {
      h += `<span class="fc-stamp">LOWER COURT</span><div class="v-head">${esc(v.headline)}</div>${bar(clamp(v.blameA), c.a, c.b)}<p class="quote">${esc(v.ruling)}</p>
<div><div class="label">Saza</div>${list(v.sentences)}</div><div class="meme-line">${esc(v.meme)}</div>${c.ai ? '' : `<div class="fc-why">AI judge unavailable, standard ruling di gayi. Reason: ${esc(c.why)}</div>`}`;
      if (ap) {
        const r = ap.result;
        h += `<span class="fc-stamp hc">HIGH COURT: ${esc(String(r.outcome).toUpperCase())}</span><div class="label">@${esc(ap.by)} ki appeal: "${esc(ap.reason)}"</div>${bar(clamp(r.blameA), c.a, c.b)}
<p class="quote">${esc(r.ruling)}</p>${list(r.sentences)}<div class="meme-line">${esc(r.meme)}</div>${ap.ai ? '' : `<div class="fc-why">High Court AI unavailable. Reason: ${esc(ap.why)}</div>`}<div class="fc-why">Final order. Ab aur appeal nahi. 🔒</div>`;
      } else {
        h += `<div class="fc-hc"><b>⚖️ High Court mein appeal</b><textarea class="textarea" id="ap-${c.id}" placeholder="Faisla galat kyun hai? (weak appeal = jurmana 😈)"></textarea><button class="btn sun sm" data-act="appeal" data-id="${c.id}">⚖️ Appeal file karo</button><small class="fc-why">Sirf ek appeal. High Court ka faisla antim.</small></div>`;
      }
      h += `<div class="v-actions"><button class="btn sun sm" data-act="copy" data-id="${c.id}">📋 Group pe bhejo</button><a class="btn lime sm" href="#wheel">🎡 Saza wheel</a></div>`;
    }
    return `${h}</div>`;
  }

  /**
   * Refresh.
   * @param {*} quiet - Quiet.
   * @returns {Promise<*>} Resolves when the work is done.
   */
  async function refresh(quiet) {
    try {
      Object.assign(data, await api('state'));
      paint();
      if (!quiet) {
        setMsg('');
      }
    } catch (e) {
      if (!quiet) {
        setMsg(e.message);
      }
    }
  }
  /**
   * Run.
   * @param {HTMLElement} btn - Btn.
   * @param {string} label - Label.
   * @param {Function} fn - Fn.
   * @param {*} shakeId - Shake id.
   * @returns {Promise<*>} Resolves when the work is done.
   */
  async function run(btn, label, fn, shakeId) {
    const old = btn.textContent;
    btn.disabled = true;
    btn.textContent = label;
    try {
      Object.assign(data, await fn());
      paint();
      setMsg('');
      if (shakeId) {
        const el = $(`#case-${shakeId}`);
        if (el) {
          el.classList.add('fc-shake');
        }
      }
    } catch (e) {
      setMsg(e.message);
    } finally {
      btn.disabled = false;
      btn.textContent = old;
    }
  }

  /**
   * On click.
   * @param {*} e - E.
   * @returns {Promise<*>} Resolves when the work is done.
   */
  async function onClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b) {
      return;
    }
    const act = b.dataset.act,
      id = b.dataset.id,
      v = b.dataset.v;
    if (act === 'login' || act === 'signup') {
      const name = $('#fcU').value,
        pin = $('#fcP').value;
      b.disabled = true;
      try {
        const j = await api(act, { name, pin });
        sess = { name: j.name, token: j.token };
        localStorage.setItem(SK, JSON.stringify(sess));
        shell();
        refresh(true);
      } catch (er) {
        setMsg(er.message);
      } finally {
        b.disabled = false;
      }
    } else if (act === 'logout') {
      sess = null;
      localStorage.removeItem(SK);
      data = { friends: [], cases: [] };
      shell();
    } else if (act === 'refresh') {
      refresh();
    } else if (act === 'cat') {
      ui.cat = v;
      [...$('#fcCats').children].forEach((x) => x.setAttribute('aria-pressed', x === b));
    } else if (act === 'mood') {
      ui.mood = v;
      [...$('#fcMoods').children].forEach((x) => x.setAttribute('aria-pressed', x === b));
    } else if (act === 'pick') {
      ui.sel = v;
      [...$('#fcSel').children].forEach((x) => x.setAttribute('aria-pressed', x === b));
    } else if (act === 'addf') {
      const f = $('#fcAdd').value;
      run(b, '…', () => api('addfriend', { friend: f })).then(() => {
        $('#fcAdd').value = '';
      });
    } else if (act === 'file') {
      if (!ui.sel) {
        return setMsg('Pehle kisi dost ko chuno.');
      }
      run(b, '📨 Case file ho raha hai…', () =>
        api('file', { against: ui.sel, cat: ui.cat, mood: ui.mood, side: $('#fcSide').value })
      ).then(() => {
        if (!$('#fcMsg').textContent) {
          $('#fcSide').value = '';
          setMsg('Case file ho gaya! Dost ko bolo ki Friends Court mein jawab de. ✅', true);
        }
      });
    } else if (act === 'reply') {
      run(
        b,
        '⚖️ Judge soch rahe hain…',
        () => api('reply', { id, side: ($(`#rp-${id}`) || {}).value }),
        id
      );
    } else if (act === 'force') {
      run(b, '⚖️ Judge soch rahe hain…', () => api('force', { id }), id);
    } else if (act === 'appeal') {
      run(
        b,
        '⚖️ High Court soch raha hai…',
        () => api('appeal', { id, reason: ($(`#ap-${id}`) || {}).value }),
        id
      );
    } else if (act === 'copy') {
      const c = data.cases.find((x) => x.id === id),
        f = c.appeal ? c.appeal.result : c.verdict,
        A = clamp(f.blameA);
      const txt = `⚖️ Friends Court\n@${c.a} vs @${c.b} (${c.cat})\n@${c.a} ${A}% | @${c.b} ${100 - A}%\n${f.ruling}\nSaza: ${(f.sentences || []).join(' / ')}${c.appeal ? '\n(High Court ka antim faisla)' : ''}`;
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(
        () => {
          b.textContent = '✅ Copy ho gaya';
        },
        () => prompt('Copy karo:', txt)
      );
    }
  }

  /**
   * Hide old button.
   */
  function hideOldButton() {
    document.querySelectorAll('button,a').forEach((el) => {
      if (
        (sec && sec.contains(el)) ||
        el.closest('nav') ||
        !/friends court/i.test(el.textContent)
      ) {
        return;
      }
      if (getComputedStyle(el).position === 'fixed') {
        el.style.display = 'none';
      }
    });
  }

  /**
   * Routing.
   */
  function routing() {
    const sync = () => {
      const on = location.hash === '#friends';
      document.querySelectorAll('main > .view').forEach((x) => {
        if (x !== sec) {
          x.style.display = on ? 'none' : '';
        }
      });
      sec.style.display = on ? 'block' : 'none';
      document.querySelectorAll('nav.tabs .tab').forEach((t) => {
        const me = t.dataset.tab === 'friends';
        if (on) {
          t.classList.toggle('active', me);
        }
        t.setAttribute('aria-current', on && me ? 'page' : 'false');
      });
      if (on) {
        window.scrollTo(0, 0);
        if (sess) {
          refresh(true);
        }
      }
    };
    addEventListener('hashchange', sync);
    sync();
    setInterval(() => {
      if (location.hash === '#friends' && sess && !document.hidden) {
        refresh(true);
      }
    }, 15000);
  }

  /**
   * Build.
   */
  function build() {
    if ($('#view-friends')) {
      return;
    }
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
    const tabs = $('nav.tabs'),
      messTab = tabs && $('[data-tab="mess"]', tabs),
      messView = $('#view-mess');
    if (tabs) {
      const t = document.createElement('a');
      t.className = 'tab';
      t.href = '#friends';
      t.dataset.tab = 'friends';
      t.textContent = '🤝 Friends Court';
      messTab ? tabs.insertBefore(t, messTab) : tabs.appendChild(t);
    }
    sec = document.createElement('section');
    sec.className = 'view';
    sec.id = 'view-friends';
    sec.style.display = 'none';
    sec.innerHTML = `<div class="wrap"><div class="court-head"><div><div class="eyebrow">Court no. 2.5 · Yaar-yaar ke jhagde</div><h1>Friends Court 🤝</h1>
<p>Apne dost pe case karo. Wo apni side bolega, AI judge faisla + saza dega, aur na jame to High Court mein appeal (sirf ek baar!).</p></div></div><div id="fcApp"></div></div>`;
    messView ? messView.parentNode.insertBefore(sec, messView) : $('main').appendChild(sec);
    sec.addEventListener('click', onClick);
    shell();
    if (sess) {
      refresh(true);
    }
    routing();
    [0, 400, 1200, 3000].forEach((t) => setTimeout(hideOldButton, t));
    new MutationObserver(() => hideOldButton()).observe(document.body, { childList: true });
  }
  build();
})();
