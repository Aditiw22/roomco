// Friends Court: tab (Room > Friends > Mess), interactive cases, AI judge UI
(() => {
  'use strict';
  const API = '/api/friends';
  const KINDS = [
    ['money', 'Borrowed money / things'],
    ['expense', 'Shared expense'],
    ['noise', 'Noise / habits'],
    ['food', 'Food / mess'],
    ['betrayal', 'Gossip / trust'],
    ['plan', 'Plans / trips'],
    ['other', 'Something else'],
  ];
  const STATUS = {
    awaiting_defence: 'Waiting for defence',
    awaiting_answer: 'Judge has a question',
    judging: 'Judge is thinking',
    verdict: 'Verdict delivered',
  };
  const ACT = ['active', 'selected', 'is-active', 'current', 'on'];
  const store = {
    get: (k) => {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    },
    set: (k, v) => {
      try {
        localStorage.setItem(k, v);
      } catch {
        /* ignore */
      }
    },
    del: (k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        /* ignore */
      }
    },
  };
  const S = {
    token: store.get('fc_token'),
    me: null,
    friends: [],
    cases: [],
    view: 'cases',
    open: null,
    msg: '',
    mode: 'login',
    to: '',
  };
  let panel,
    tab,
    bar,
    hidden = [],
    shown = false;

  const h = (tag, p = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(p)) {
      if (k === 'class') {
        e.className = v;
      } else if (k === 'style' && typeof v === 'object') {
        Object.assign(e.style, v);
      } else if (k.startsWith('on')) {
        e.addEventListener(k.slice(2), v);
      } else if (v !== false && v != null) {
        e.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const c of kids.flat()) {
      if (c != null && c !== false) {
        e.append(c.nodeType ? c : document.createTextNode(c));
      }
    }
    return e;
  };

  /**
   * Api.
   * @param {Object} options - Options object.
   * @returns {Promise<*>} Resolves when the work is done.
   */
  async function api(action, data = {}) {
    const r = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, token: S.token, ...data }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      throw new Error(j.error || 'Something went wrong');
    }
    return j;
  }
  /**
   * Refresh.
   * @returns {Promise<*>} Resolves when the work is done.
   */
  async function refresh() {
    const j = await api('me');
    S.me = j.me;
    S.friends = j.friends;
    S.cases = j.cases;
  }
  /**
   * Act.
   * @param {*} action - Action.
   * @param {Object} data - Data.
   * @returns {Promise<*>} Resolves when the work is done.
   */
  async function act(action, data) {
    try {
      await api(action, data);
    } finally {
      await refresh().catch(() => {});
    }
  }
  /**
   * Logout.
   * @param {*} quiet - Quiet.
   */
  function logout(quiet) {
    S.token = null;
    S.me = null;
    S.open = null;
    store.del('fc_token');
    if (!quiet) {
      S.msg = 'Signed out.';
    }
  }
  /**
   * Run.
   * @param {Function} fn - Fn.
   * @returns {Promise<*>} Resolves when the work is done.
   */
  async function run(fn) {
    S.msg = '';
    try {
      await fn();
    } catch (e) {
      S.msg = e.message;
      if (/sign in again/i.test(e.message)) {
        logout(true);
      }
    }
    draw();
  }

  const label = (text, name, o = {}) =>
    h('label', {}, text, h('input', { name, required: true, ...o }));
  const who = (u) => `${u.name} (@${u.handle}${u.hostel ? `, ${u.hostel}` : ''})`;
  const cur = () => S.cases.find((c) => c.id === S.open);
  const sig = (c) => c && `${c.status}${c.defence ? 1 : 0}${c.answer ? 1 : 0}`;

  /**
   * Auth view.
   */
  function authView() {
    const reg = S.mode === 'register';
    return h(
      'form',
      {
        class: 'fc-card',
        onsubmit: (e) => {
          e.preventDefault();
          const d = Object.fromEntries(new FormData(e.target));
          run(async () => {
            const j = await api(S.mode, d);
            S.token = j.token;
            store.set('fc_token', j.token);
            await refresh();
          });
        },
      },
      h('h3', {}, reg ? 'Create your Friends Court account' : 'Sign in to Friends Court'),
      reg ? label('Your name', 'name', { maxlength: 40, autocomplete: 'name' }) : null,
      label('Handle (a-z, 0-9, _)', 'handle', {
        pattern: '[a-z0-9_]{3,20}',
        maxlength: 20,
        autocomplete: 'username',
        autocapitalize: 'none',
      }),
      reg ? label('Your hostel / PG / day scholar', 'hostel', { maxlength: 40 }) : null,
      label('PIN (4-6 digits)', 'pin', {
        type: 'password',
        inputmode: 'numeric',
        pattern: '[0-9]{4,6}',
        maxlength: 6,
        autocomplete: reg ? 'new-password' : 'current-password',
      }),
      h('button', { class: 'fc-btn', type: 'submit' }, reg ? 'Create account' : 'Sign in'),
      h(
        'button',
        {
          class: 'fc-link',
          type: 'button',
          onclick: () => {
            S.mode = reg ? 'login' : 'register';
            S.msg = '';
            draw();
          },
        },
        reg ? 'Already have an account? Sign in' : 'New here? Create account'
      )
    );
  }

  /**
   * Cases view.
   */
  function casesView() {
    return h(
      'div',
      {},
      h('button', { class: 'fc-link', onclick: () => run(refresh) }, '↻ Refresh'),
      S.cases.length
        ? S.cases.map((c) => {
            const other = c.plaintiff.handle === S.me.handle ? c.defendant : c.plaintiff;
            const mine =
              (c.status === 'awaiting_defence' && c.defendant.handle === S.me.handle) ||
              (c.status === 'awaiting_answer' && c[c.question.to].handle === S.me.handle);
            return h(
              'button',
              {
                class: 'fc-card',
                onclick: () => {
                  S.open = c.id;
                  draw();
                },
              },
              h('strong', {}, c.title),
              h('br'),
              h('span', {}, `vs ${other.name} (@${other.handle})`),
              ' ',
              h(
                'span',
                { class: `fc-status${mine ? ' you' : ''}` },
                mine ? 'Your turn' : STATUS[c.status]
              )
            );
          })
        : h('p', {}, 'No cases yet. Add a friend, then file one!')
    );
  }

  /**
   * Friends view.
   */
  function friendsView() {
    return h(
      'div',
      {},
      h(
        'form',
        {
          class: 'fc-card',
          onsubmit: (e) => {
            e.preventDefault();
            const v = e.target.elements.handle.value;
            run(() => act('addFriend', { handle: v }));
          },
        },
        label('Add a friend by handle (any hostel works)', 'handle', {
          maxlength: 21,
          autocapitalize: 'none',
        }),
        h('button', { class: 'fc-btn', type: 'submit' }, 'Add friend')
      ),
      S.friends.length
        ? S.friends.map((f) =>
            h(
              'div',
              { class: 'fc-card fc-row' },
              h('span', {}, `${f.name} (@${f.handle}) · ${f.hostel}`),
              h(
                'button',
                {
                  class: 'fc-chip',
                  onclick: () => {
                    S.to = f.handle;
                    S.view = 'file';
                    draw();
                  },
                },
                'File case'
              )
            )
          )
        : h('p', {}, 'No friends yet. Ask them to create an account and share their handle.')
    );
  }

  /**
   * File view.
   */
  function fileView() {
    if (!S.friends.length) {
      return h('p', {}, 'Add a friend first, then you can file a case.');
    }
    return h(
      'form',
      {
        class: 'fc-card',
        onsubmit: (e) => {
          e.preventDefault();
          const d = Object.fromEntries(new FormData(e.target));
          run(async () => {
            const j = await api('fileCase', d);
            await refresh();
            S.open = j.id;
            S.msg = 'Case filed. Your friend can now give their side.';
          });
        },
      },
      h(
        'label',
        {},
        'Against',
        h(
          'select',
          { name: 'against', required: true },
          S.friends.map((f) =>
            h(
              'option',
              { value: f.handle, selected: f.handle === S.to },
              `${f.name} (@${f.handle}, ${f.hostel})`
            )
          )
        )
      ),
      h(
        'label',
        {},
        'Type of case',
        h(
          'select',
          { name: 'kind' },
          KINDS.map(([v, t]) => h('option', { value: v }, t))
        )
      ),
      label('Case title', 'title', { maxlength: 100 }),
      h(
        'label',
        {},
        'Where did it happen? (optional: hostel, canteen, online, trip...)',
        h('input', { name: 'place', maxlength: 80 })
      ),
      h(
        'label',
        {},
        'Your story (be fair, the judge reads both sides)',
        h('textarea', { name: 'story', required: true, maxlength: 1000, rows: 5 })
      ),
      h('button', { class: 'fc-btn', type: 'submit' }, 'File case')
    );
  }

  /**
   * Verdict card.
   * @param {*} c - C.
   */
  function verdictCard(c) {
    const v = c.verdict,
      pb = v.plaintiffBlame,
      d = 100 - pb;
    const names = {
      plaintiff: c.plaintiff.name,
      defendant: c.defendant.name,
      both: 'Both of you',
      nobody: 'Nobody',
    };
    const bar = h(
      'div',
      {
        class: 'fc-bar',
        role: 'img',
        'aria-label': `${c.plaintiff.name} ${pb}% blame, ${c.defendant.name} ${d}% blame`,
      },
      h('span', { class: 'p' }),
      h('span', { class: 'd' })
    );
    bar.children[0].style.width = `${pb}%`;
    bar.children[1].style.width = `${d}%`;
    return h(
      'div',
      { class: 'fc-verdict' },
      h('h3', {}, `🏛️ ${v.title}`),
      bar,
      h(
        'p',
        { class: 'fc-legend' },
        `${c.plaintiff.name}: ${pb}% blame · ${c.defendant.name}: ${d}% blame`
      ),
      h('p', {}, v.reasoning),
      v.punishment
        ? h('p', {}, h('strong', {}, `Saza for ${names[v.punishFor]}: `), v.punishment)
        : null,
      v.advice ? h('p', {}, `🤝 ${v.advice}`) : null,
      v.serious
        ? h(
            'p',
            { class: 'fc-msg' },
            'This sounds serious. Please talk to your warden, a counsellor or someone you trust.'
          )
        : null
    );
  }

  /**
   * Titled card with one paragraph.
   * @param {string} t - Heading.
   * @param {string} text - Body.
   * @returns {HTMLElement} Card.
   */
  function caseBox(t, text) {
    return h('div', { class: 'fc-card' }, h('h4', {}, t), h('p', {}, text));
  }

  /**
   * Card with a textarea form.
   * @param {string} lbl - Label.
   * @param {string} btn - Button text.
   * @param {Function} fn - Called with the trimmed text.
   * @returns {HTMLElement} Form.
   */
  function caseAsk(lbl, btn, fn) {
    return h(
      'form',
      {
        class: 'fc-card',
        onsubmit: (e) => {
          e.preventDefault();
          const t = e.target.elements.t.value.trim();
          if (t) {
            run(() => fn(t));
          }
        },
      },
      h('label', {}, lbl, h('textarea', { name: 't', required: true, maxlength: 1000, rows: 4 })),
      h('button', { class: 'fc-btn', type: 'submit' }, btn)
    );
  }

  /**
   * Waiting message.
   * @param {string} t - Text.
   * @returns {HTMLElement} Paragraph.
   */
  function caseWait(t) {
    return h('p', { class: 'fc-msg', role: 'status' }, `⏳ ${t} This page updates by itself.`);
  }

  /**
   * Back to the case list.
   * @returns {HTMLElement} Button.
   */
  function caseBackButton() {
    return h(
      'button',
      {
        class: 'fc-link',
        onclick: () => {
          S.open = null;
          S.msg = '';
          draw();
        },
      },
      '← All cases'
    );
  }

  /**
   * Header and story cards.
   * @param {Object} c - Case.
   * @returns {Array} Elements.
   */
  function caseStoryParts(c) {
    const parts = [
      caseBackButton(),
      h('h3', {}, c.title),
      h(
        'p',
        { class: 'fc-sub' },
        `${who(c.plaintiff)} vs ${who(c.defendant)}${c.place ? ` · ${c.place}` : ''}`
      ),
      caseBox(`${c.plaintiff.name}'s story`, c.story),
    ];
    if (c.defence) {
      parts.push(caseBox(`${c.defendant.name}'s side`, c.defence));
    }
    if (c.question) {
      parts.push(caseBox(`Judge asks ${c[c.question.to].name}`, c.question.text));
    }
    if (c.answer) {
      parts.push(caseBox('Answer', c.answer));
    }
    return parts;
  }

  /**
   * Status-dependent action area.
   * @param {Object} c - Case.
   * @returns {HTMLElement|null} Element or null.
   */
  function caseActionPart(c) {
    const me = S.me.handle;
    if (c.status === 'awaiting_defence') {
      return c.plaintiff.handle === me
        ? caseWait(`Waiting for ${c.defendant.name} to give their side.`)
        : caseAsk('Your side of the story', 'Submit my side', (t) =>
            act('defend', { id: c.id, text: t })
          );
    }
    if (c.status === 'awaiting_answer') {
      return c[c.question.to].handle === me
        ? caseAsk('Your answer to the judge', 'Answer the judge', (t) =>
            act('answer', { id: c.id, text: t })
          )
        : caseWait(`Waiting for ${c[c.question.to].name} to answer the judge.`);
    }
    if (c.status === 'judging') {
      return h(
        'button',
        { class: 'fc-btn', onclick: () => run(() => act('retry', { id: c.id })) },
        'Ask the judge again'
      );
    }
    return c.verdict ? verdictCard(c) : null;
  }

  /**
   * Single case page.
   * @returns {HTMLElement} Case view.
   */
  function caseView() {
    const c = cur();
    if (!c) {
      S.open = null;
      return casesView();
    }
    const parts = caseStoryParts(c);
    const action = caseActionPart(c);
    if (action) {
      parts.push(action);
    }
    return h('div', {}, parts);
  }

  /**
   * Main view.
   */
  function mainView() {
    const tabs = [
      ['cases', '⚖️ Cases'],
      ['friends', '👥 Friends'],
      ['file', '📝 File a case'],
    ];
    return h(
      'div',
      {},
      h(
        'div',
        { class: 'fc-top' },
        h('span', {}, who(S.me)),
        h(
          'button',
          {
            class: 'fc-link',
            onclick: () => {
              logout();
              draw();
            },
          },
          'Sign out'
        )
      ),
      h(
        'div',
        { class: 'fc-subnav', role: 'tablist' },
        tabs.map(([k, l]) => {
          const on = S.view === k && !S.open;
          return h(
            'button',
            {
              role: 'tab',
              'aria-selected': String(on),
              class: `fc-chip${on ? ' on' : ''}`,
              onclick: () => {
                S.view = k;
                S.open = null;
                S.msg = '';
                draw();
              },
            },
            l
          );
        })
      ),
      S.open
        ? caseView()
        : S.view === 'friends'
          ? friendsView()
          : S.view === 'file'
            ? fileView()
            : casesView()
    );
  }

  /**
   * Draw.
   */
  function draw() {
    if (!panel) {
      return;
    }
    panel.replaceChildren(
      h('h2', {}, '🤝 Friends Court'),
      h(
        'p',
        { class: 'fc-sub' },
        'Dost se jhagda? Kisi bhi hostel ka ho, AI judge sirf kahani dekhta hai.'
      ),
      S.msg ? h('p', { class: 'fc-msg', role: 'status' }, S.msg) : null,
      S.me ? mainView() : authView()
    );
  }

  // ---- tab placement: Room Court > Friends Court > Mess Court ----
  /**
   * Find tab.
   * @param {*} re - Re.
   */
  function findTab(re) {
    const all = [...document.querySelectorAll('button,a,[role=tab],li,div,span')].filter(
      (e) => e.textContent.length < 40 && re.test(e.textContent) && !e.closest('[data-fc]')
    );
    const pref = all.filter((e) => e.matches('button,a,[role=tab],li'));
    const pool = pref.length ? pref : all;
    return (
      pool.find((e) => e.parentElement && e.parentElement.children.length >= 3) || pool[0] || null
    );
  }

  /**
   * Kill old.
   */
  function killOld() {
    document
      .querySelectorAll(
        '[id*="friend" i],[class*="friend" i],[aria-label*="friend" i],[title*="friend" i]'
      )
      .forEach((el) => {
        if (el.closest('[data-fc]')) {
          return;
        }
        if (getComputedStyle(el).position === 'fixed') {
          el.remove();
        }
      });
  }

  /**
   * Find the element the panel goes after.
   * @returns {HTMLElement} Anchor.
   */
  function showAnchor() {
    let node = bar;
    while (node.parentElement && node.parentElement !== document.body && !node.nextElementSibling) {
      node = node.parentElement;
    }
    return node;
  }

  /**
   * Page elements after the anchor that the panel replaces.
   * @param {HTMLElement} node - Anchor.
   * @returns {HTMLElement[]} Siblings.
   */
  function showSiblings(node) {
    const sibs = [];
    for (let s = node.nextElementSibling; s; s = s.nextElementSibling) {
      if (
        s !== panel &&
        !s.matches('script,style,link') &&
        s.style.display !== 'none' &&
        getComputedStyle(s).position !== 'fixed'
      ) {
        sibs.push(s);
      }
    }
    return sibs;
  }

  /**
   * Place the panel inline and hide the page content it replaces.
   * @param {HTMLElement} node - Anchor.
   * @param {HTMLElement[]} sibs - Siblings to hide.
   */
  function showInline(node, sibs) {
    node.after(panel);
    hidden = sibs.map((s) => [s, s.style.display]);
    sibs.forEach((s) => {
      s.style.display = 'none';
    });
    panel.classList.remove('fc-overlay');
  }

  /**
   * First opaque page background colour.
   * @returns {string} CSS colour.
   */
  function showBackground() {
    const clear = /rgba\(0, 0, 0, 0\)|transparent/;
    let bg = getComputedStyle(document.body).backgroundColor;
    if (clear.test(bg)) {
      bg = getComputedStyle(document.documentElement).backgroundColor;
    }
    return clear.test(bg) ? 'Canvas' : bg;
  }

  /**
   * Place the panel as an overlay below or above the tab bar.
   */
  function showOverlay() {
    document.body.append(panel);
    panel.classList.add('fc-overlay');
    const r = bar.getBoundingClientRect();
    panel.style.top = '0';
    panel.style.bottom = '0';
    if (r.top > innerHeight / 2) {
      panel.style.bottom = `${innerHeight - r.top}px`;
    } else {
      panel.style.top = `${r.bottom}px`;
    }
    panel.style.background = showBackground();
  }

  /**
   * Mark the Friends tab as the current one.
   */
  function showMarkTab() {
    [...bar.children].forEach((c) => {
      ACT.forEach((a) => c.classList.remove(a));
      c.removeAttribute('aria-current');
    });
    tab.classList.add(tab.dataset.fcAct || 'active');
    tab.setAttribute('aria-current', 'page');
  }

  /**
   * Show the Friends Court panel.
   */
  function show() {
    if (shown) {
      return;
    }
    shown = true;
    const node = showAnchor();
    const sibs = showSiblings(node);
    if (sibs.length) {
      showInline(node, sibs);
    } else {
      showOverlay();
    }
    showMarkTab();
    panel.hidden = false;
    draw();
  }

  /**
   * Hide.
   */
  function hide() {
    if (!shown) {
      return;
    }
    shown = false;
    panel.hidden = true;
    hidden.forEach(([s, d]) => {
      s.style.display = d;
    });
    hidden = [];
    ACT.forEach((a) => tab.classList.remove(a));
    tab.removeAttribute('aria-current');
  }

  /**
   * Mount.
   */
  function mount() {
    const mess = findTab(/mess\s*court/i);
    if (!mess) {
      return false;
    }
    bar = mess.parentElement;
    const room = findTab(/room\s*court/i);
    const live = [...bar.children].find((c) => ACT.some((a) => c.classList.contains(a)));
    tab = mess.cloneNode(true);
    tab.setAttribute('data-fc', '');
    tab.dataset.fcAct = (live && ACT.find((a) => live.classList.contains(a))) || 'active';
    [...tab.attributes].forEach((a) => {
      if (/^(on|data-(?!fc)|aria-(controls|current|selected)|id$|href$)/.test(a.name)) {
        tab.removeAttribute(a.name);
      }
    });
    tab.setAttribute('role', mess.getAttribute('role') || 'button');
    tab.setAttribute('tabindex', '0');
    ACT.forEach((a) => tab.classList.remove(a));
    const w = document.createTreeWalker(tab, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      n.nodeValue = n.nodeValue
        .replace(/\p{Extended_Pictographic}\uFE0F?/gu, '🤝')
        .replace(/mess\s*court/i, 'Friends Court');
    }
    mess.before(tab);
    if (room && room.parentElement === bar) {
      tab.before(room);
    }
    const go = (e) => {
      e.preventDefault();
      e.stopPropagation();
      show();
    };
    tab.addEventListener('click', go);
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        go(e);
      }
    });
    bar.addEventListener(
      'click',
      (e) => {
        if (shown && !tab.contains(e.target)) {
          hide();
        }
      },
      true
    );
    return true;
  }

  /**
   * Init.
   */
  function init() {
    panel = h('section', {
      class: 'fc-panel',
      id: 'friends-court-panel',
      'data-fc': '',
      hidden: true,
      'aria-label': 'Friends Court',
    });
    document.body.append(panel);
    killOld();
    let n = 0;
    const t = setInterval(() => {
      killOld();
      if (!tab) {
        mount();
      }
      if (++n > 40) {
        clearInterval(t);
      }
    }, 250);
    if (S.token) {
      refresh()
        .then(draw)
        .catch(() => {
          logout(true);
          draw();
        });
    }
    setInterval(async () => {
      if (!S.me || !shown || !S.open || document.hidden) {
        return;
      }
      const before = sig(cur());
      if (!before || cur().status === 'verdict') {
        return;
      }
      await refresh().catch(() => {});
      if (sig(cur()) !== before) {
        draw();
      }
    }, 6000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
