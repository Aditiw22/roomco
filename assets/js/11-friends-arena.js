/* Friends Court: add friends by username, file online cases, AI judge with cross-examination. */
(() => {
  'use strict';
  const CATS = [
    'Paisa / Udhaar',
    'Plan cancel',
    'Seen-zone / Ghosting',
    'Cheez udhaar li',
    'Gossip / Secrets',
    'Game / Movie fight',
    'Late / Waiting',
    'Other',
  ];
  const STATUS = {
    awaiting_defense: 'Waiting for defense',
    cross_exam: 'Cross-examination',
    judged: 'Verdict given',
  };
  const S = {
    token: null,
    me: null,
    friends: [],
    incoming: [],
    outgoing: [],
    cases: [],
    tab: 'cases',
    openId: null,
    sig: '',
    msg: '',
    draftTo: '',
  };
  try {
    S.token = localStorage.getItem('fa2_token');
    S.me = localStorage.getItem('fa2_user');
  } catch (e) {
    /* storage blocked */
  }
  const store = (k, v) => {
    try {
      if (v === null || v === undefined) {
        localStorage.removeItem(k);
      } else {
        localStorage.setItem(k, v);
      }
    } catch (e) {
      /* ignore */
    }
  };
  let uid = 0,
    lastFocus = null;

  /**
   * H.
   * @param {*} tag - Tag.
   * @param {*} attrs - Attrs.
   * @param {...*} kids - Kids.
   */
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [n, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) {
        continue;
      }
      if (n === 'class') {
        e.className = v;
      } else if (n === 'text') {
        e.textContent = v;
      } else if (n.startsWith('on')) {
        e.addEventListener(n.slice(2), v);
      } else {
        e.setAttribute(n, v === true ? '' : v);
      }
    }
    for (const c of kids.flat()) {
      if (c === null || c === undefined || c === false) {
        continue;
      }
      e.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return e;
  }
  const btn = (label, fn, cls) =>
    h('button', { class: `fa-btn ${cls || ''}`, type: 'button', onclick: fn, text: label });
  const field = (label, el) => {
    if (!el.id) {
      el.id = `fa-f${++uid}`;
    }
    return h('div', { class: 'fa-field' }, h('label', { for: el.id, text: label }), el);
  };

  /**
   * Api.
   * @param {*} action - Action.
   * @param {Object} data - Data.
   * @returns {Promise<*>} Resolves when the work is done.
   */
  async function api(action, data) {
    const r = await fetch('/api/friends', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, token: S.token, ...data }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && S.token && action !== 'login' && action !== 'register') {
      logout('Session expired. Please log in again.');
    }
    if (!r.ok) {
      throw new Error(
        j.message ||
          (r.status === 404
            ? 'Friends Court API is not deployed yet.'
            : 'Something went wrong. Try again.')
      );
    }
    return j;
  }
  /**
   * Apply snap.
   * @param {number} j - J.
   */
  function applySnap(j) {
    S.me = j.me || S.me;
    S.friends = j.friends || [];
    S.incoming = j.incoming || [];
    S.outgoing = j.outgoing || [];
    S.cases = j.cases || [];
    const rest = Object.fromEntries(
      Object.entries(j).filter(([key]) => key !== 'openId' && key !== 'busy')
    );
    S.sig = JSON.stringify(rest);
  }
  const refresh = async () => applySnap(await api('state'));
  /**
   * Logout.
   * @param {string} msg - Msg.
   */
  function logout(msg) {
    S.token = null;
    S.me = null;
    S.cases = [];
    S.openId = null;
    store('fa2_token', null);
    store('fa2_user', null);
    S.msg = msg || '';
    render();
  }
  /**
   * Act.
   * @param {*} action - Action.
   * @param {Object} data - Data.
   * @param {*} note - Note.
   * @returns {Promise<*>} Resolves when the work is done.
   */
  async function act(action, data, note) {
    S.msg = note || 'Working…';
    paintMsg();
    try {
      const j = await api(action, data);
      applySnap(j);
      if (j.openId) {
        S.openId = j.openId;
        S.tab = 'cases';
      }
      S.msg = j.busy ? 'The judge is already working on it…' : '';
      if (action === 'friend_request') {
        S.msg = '✅ Done! Request sent (or added instantly if they had asked you).';
      }
      if (action === 'case_file') {
        S.draftTo = '';
      }
    } catch (e) {
      S.msg = `⚠️ ${e.message}`;
    }
    render();
  }

  const myTurn = (c) =>
    (c.status === 'awaiting_defense' && c.role === 'd') ||
    (c.status === 'cross_exam' && !c.answered[c.role]);

  // ---------- views ----------
  /**
   * View auth.
   */
  function viewAuth() {
    const u = h('input', {
      id: 'fa-u',
      autocomplete: 'username',
      maxlength: 20,
      autocapitalize: 'none',
      placeholder: 'username (a-z, 0-9, _)',
    });
    const p = h('input', {
      id: 'fa-p',
      type: 'password',
      autocomplete: 'current-password',
      maxlength: 64,
      placeholder: 'password (6+ characters)',
    });
    const go = async (mode) => {
      S.msg = 'Please wait…';
      paintMsg();
      try {
        const j = await api(mode, { username: u.value, password: p.value });
        S.token = j.token;
        S.me = j.username;
        store('fa2_token', S.token);
        store('fa2_user', S.me);
        await refresh();
        S.msg = '';
      } catch (e) {
        S.msg = `⚠️ ${e.message}`;
      }
      render();
    };
    return h(
      'form',
      {
        class: 'fa-form',
        onsubmit: (e) => {
          e.preventDefault();
          go('login');
        },
      },
      h('p', {
        class: 'fa-sub',
        text: 'Make a free account, add friends by username and file cases against them. An AI judge hears both sides and gives a fair (and funny) verdict.',
      }),
      field('Username', u),
      field('Password', p),
      h(
        'div',
        { class: 'fa-row' },
        h('button', { class: 'fa-btn', type: 'submit', text: 'Log in' }),
        btn('Create account', () => go('register'), 'fa-alt')
      )
    );
  }

  /**
   * View friends.
   */
  function viewFriends() {
    const inp = h('input', {
      maxlength: 20,
      autocapitalize: 'none',
      autocomplete: 'off',
      placeholder: "friend's username",
    });
    const add = h(
      'form',
      {
        class: 'fa-form',
        onsubmit: (e) => {
          e.preventDefault();
          act('friend_request', { to: inp.value }, 'Sending request…');
        },
      },
      field('Add a friend by username', inp),
      h('button', { class: 'fa-btn', type: 'submit', text: 'Send request' })
    );
    const row = (u, ...b) =>
      h(
        'div',
        { class: 'fa-item' },
        h('strong', { text: `@${u}` }),
        h('span', { class: 'fa-row' }, b)
      );
    return h(
      'div',
      {},
      add,
      S.incoming.length ? h('h3', { text: 'Requests for you' }) : null,
      S.incoming.map((u) =>
        row(
          u,
          btn('Accept', () => act('friend_accept', { from: u })),
          btn('Decline', () => act('friend_decline', { from: u }), 'fa-alt')
        )
      ),
      S.outgoing.length ? h('h3', { text: 'Sent requests' }) : null,
      S.outgoing.map((u) =>
        row(
          u,
          btn('Cancel', () => act('friend_cancel', { to: u }), 'fa-alt')
        )
      ),
      h('h3', { text: `Your friends (${S.friends.length})` }),
      S.friends.length
        ? S.friends.map((u) =>
            row(
              u,
              btn('File a case', () => {
                S.draftTo = u;
                S.tab = 'file';
                render();
              }),
              btn(
                'Remove',
                () => confirm(`Remove @${u}?`) && act('friend_remove', { who: u }),
                'fa-alt'
              )
            )
          )
        : h('p', {
            class: 'fa-sub',
            text: 'No friends yet. Ask your friends for their username and add them above.',
          })
    );
  }

  /**
   * View file.
   */
  function viewFile() {
    if (!S.friends.length) {
      return h('p', {
        class: 'fa-sub',
        text: 'Add at least one friend first (Friends tab). You can only file cases against friends.',
      });
    }
    const to = h(
      'select',
      {},
      S.friends.map((u) => h('option', { value: u, selected: u === S.draftTo, text: `@${u}` }))
    );
    const cat = h(
      'select',
      {},
      CATS.map((c) => h('option', { value: c, text: c }))
    );
    const title = h('input', {
      maxlength: 80,
      placeholder: 'e.g. The Case of the Missing Power Bank',
    });
    const story = h('textarea', {
      maxlength: 1200,
      rows: 6,
      placeholder: 'What happened? Be honest, the judge notices contradictions 👀',
    });
    const want = h('textarea', {
      maxlength: 300,
      rows: 2,
      placeholder: 'Optional: what do you want from the judge?',
    });
    return h(
      'form',
      {
        class: 'fa-form',
        onsubmit: (e) => {
          e.preventDefault();
          act(
            'case_file',
            {
              against: to.value,
              category: cat.value,
              title: title.value,
              story: story.value,
              want: want.value,
            },
            'Filing your case…'
          );
        },
      },
      field('Case against', to),
      field('Category', cat),
      field('Case title', title),
      field('Your side of the story', story),
      field('What do you want? (optional)', want),
      h('button', { class: 'fa-btn', type: 'submit', text: '⚖️ File case' })
    );
  }

  /**
   * View cases.
   */
  function viewCases() {
    if (S.openId) {
      const c = S.cases.find((x) => x.id === S.openId);
      if (c) {
        return viewCase(c);
      }
      S.openId = null;
    }
    if (!S.cases.length) {
      return h('p', {
        class: 'fa-sub',
        text: 'No cases yet. Add a friend, then file your first case.',
      });
    }
    return h(
      'div',
      { class: 'fa-list' },
      S.cases.map((c) =>
        h(
          'button',
          {
            class: 'fa-item fa-card',
            type: 'button',
            onclick: () => {
              S.openId = c.id;
              render();
            },
          },
          h(
            'span',
            {},
            h('strong', { text: c.title }),
            h('small', { text: `@${c.plaintiff} vs @${c.defendant} · ${c.category}` })
          ),
          h('span', {
            class: `fa-chip${myTurn(c) ? ' fa-hot' : ''}`,
            text: myTurn(c) ? 'Your turn' : STATUS[c.status],
          })
        )
      )
    );
  }

  const side = (title, text, extra) =>
    h(
      'div',
      { class: 'fa-side' },
      h('strong', { text: title }),
      h('p', { text }),
      extra ? h('small', { text: extra }) : null
    );

  /**
   * Back button, title and the stories of both sides.
   * @param {Object} c - Case.
   * @returns {Array} Elements.
   */
  function caseHeaderView(c) {
    const out = [
      h('button', {
        class: 'fa-link',
        type: 'button',
        onclick: () => {
          S.openId = null;
          render();
        },
        text: '← All cases',
      }),
      h('h3', { text: c.title }),
      h('p', { class: 'fa-sub', text: `${c.category} · @${c.plaintiff} vs @${c.defendant}` }),
      side(`📣 @${c.plaintiff} (plaintiff)`, c.story, c.want ? `Wants: ${c.want}` : ''),
    ];
    if (c.defStory) {
      out.push(
        side(
          `🛡️ @${c.defendant} (defense)`,
          c.defStory,
          c.defCounter ? `Counter-ask: ${c.defCounter}` : ''
        )
      );
    }
    return out;
  }

  /**
   * Form where the defendant submits their side.
   * @param {Object} c - Case.
   * @returns {HTMLElement} Form.
   */
  function caseDefenseForm(c) {
    const st = h('textarea', {
      maxlength: 1200,
      rows: 5,
      placeholder: 'Your side of the story…',
    });
    const ct = h('textarea', {
      maxlength: 300,
      rows: 2,
      placeholder: 'Optional: what do you want from the judge?',
    });
    return h(
      'form',
      {
        class: 'fa-form',
        onsubmit: (e) => {
          e.preventDefault();
          act(
            'case_defend',
            { id: c.id, story: st.value, counter: ct.value },
            '⚖️ The judge is preparing questions…'
          );
        },
      },
      field('Your defense', st),
      field('Your counter-ask (optional)', ct),
      h('button', { class: 'fa-btn', type: 'submit', text: 'Submit defense' })
    );
  }

  /**
   * Content while the case waits for the defense.
   * @param {Object} c - Case.
   * @returns {Array} Elements.
   */
  function caseAwaitingDefense(c) {
    if (c.role === 'd') {
      return [caseDefenseForm(c)];
    }
    return [
      h('p', { class: 'fa-sub', text: `⏳ Waiting for @${c.defendant} to share their side.` }),
      btn(
        'Withdraw case',
        () => confirm('Withdraw this case?') && act('case_withdraw', { id: c.id }),
        'fa-alt'
      ),
    ];
  }

  /**
   * Status line under a cross-examination question.
   * @param {Object} c - Case.
   * @param {string} r - Role, p or d.
   * @returns {string} Text.
   */
  function caseAnswerStatus(c, r) {
    if (r === c.role) {
      return `Your answer: ${c.answers[r] || ''}`;
    }
    return c.answered[r] ? '✅ Answered' : '⏳ Waiting for the answer';
  }

  /**
   * One cross-examination question with an answer form or status.
   * @param {Object} c - Case.
   * @param {string} r - Role, p or d.
   * @returns {HTMLElement} Block.
   */
  function caseQuestionBlock(c, r) {
    const who = r === 'p' ? c.plaintiff : c.defendant;
    const q = r === 'p' ? c.qs.pq : c.qs.dq;
    const blk = h(
      'div',
      { class: 'fa-side' },
      h('strong', { text: `Question for @${who}` }),
      h('p', { text: q })
    );
    if (r === c.role && !c.answered[r]) {
      const a = h('textarea', { maxlength: 500, rows: 3, placeholder: 'Your answer…' });
      blk.append(
        h(
          'form',
          {
            class: 'fa-form',
            onsubmit: (e) => {
              e.preventDefault();
              act('case_answer', { id: c.id, answer: a.value }, 'Sending answer…');
            },
          },
          field('Your answer', a),
          h('button', { class: 'fa-btn', type: 'submit', text: 'Answer' })
        )
      );
    } else {
      blk.append(h('small', { text: caseAnswerStatus(c, r) }));
    }
    return blk;
  }

  /**
   * Cross-examination stage.
   * @param {Object} c - Case.
   * @returns {Array} Elements.
   */
  function caseCrossExam(c) {
    return [
      h(
        'div',
        { class: 'fa-judge' },
        h('strong', { text: '👨‍⚖️ Judge' }),
        h('p', { text: c.qs.opening || 'Order, order! Cross-examination begins.' })
      ),
      caseQuestionBlock(c, 'p'),
      caseQuestionBlock(c, 'd'),
      btn(
        'Judge now (skip waiting)',
        () => act('case_judge', { id: c.id }, '⚖️ The judge is thinking…'),
        'fa-alt'
      ),
    ];
  }

  /**
   * Blame split bar.
   * @param {Object} c - Case.
   * @param {Object} v - Verdict.
   * @returns {HTMLElement} Bar.
   */
  function caseBlameBar(c, v) {
    const bar = h('div', {
      class: 'fa-bar',
      role: 'img',
      'aria-label': `Blame: @${c.plaintiff} ${v.pBlame} percent, @${c.defendant} ${v.dBlame} percent`,
    });
    const pa = h('span', { class: 'fa-a' }),
      pb = h('span', { class: 'fa-b' });
    pa.style.width = `${v.pBlame}%`;
    pb.style.width = `${v.dBlame}%`;
    bar.append(pa, pb);
    return bar;
  }

  /**
   * Copy the verdict text to the clipboard (prompt fallback).
   * @param {Object} c - Case.
   * @param {Object} v - Verdict.
   */
  function caseShareVerdict(c, v) {
    const t = `⚖️ Friends Court: ${v.title}\n@${c.plaintiff} ${v.pBlame}% vs @${c.defendant} ${v.dBlame}%\n${v.ruling}${c.saza ? `\nSaza: ${c.saza.task}` : ''}`;
    (navigator.clipboard
      ? navigator.clipboard.writeText(t)
      : Promise.reject(new Error('no clipboard'))
    )
      .then(() => {
        S.msg = '📋 Verdict copied. Paste it in your group chat!';
        paintMsg();
      })
      .catch(() => prompt('Copy this verdict:', t));
  }

  /**
   * Verdict card.
   * @param {Object} c - Case.
   * @param {Object} v - Verdict.
   * @returns {HTMLElement} Card.
   */
  function caseVerdictCard(c, v) {
    return h(
      'div',
      { class: 'fa-verdict' },
      h('h4', { text: `🔨 ${v.title}` }),
      h('p', { text: v.summary }),
      v.refused
        ? null
        : [
            caseBlameBar(c, v),
            h('p', {
              class: 'fa-sub',
              text: `@${c.plaintiff} ${v.pBlame}% · @${c.defendant} ${v.dBlame}% · 🔥 drama ${v.drama}/10`,
            }),
          ],
      v.points.length
        ? h(
            'ul',
            {},
            v.points.map((p) => h('li', { text: p }))
          )
        : null,
      v.ruling ? h('p', {}, h('strong', { text: 'Ruling: ' }), v.ruling) : null,
      v.roast ? h('p', { class: 'fa-roast', text: `🔥 ${v.roast}` }) : null,
      v.advice ? h('p', {}, h('strong', { text: 'Judge advises: ' }), v.advice) : null,
      v.offline ? h('small', { text: 'Fallback verdict: the AI judge was unavailable.' }) : null
    );
  }

  /**
   * Punishment (saza) block.
   * @param {Object} c - Case.
   * @returns {HTMLElement} Block.
   */
  function caseSazaBlock(c) {
    const s = c.saza,
      me = c.role;
    const mine =
      s.for === 'both' ||
      (s.for === 'plaintiff' && me === 'p') ||
      (s.for === 'defendant' && me === 'd');
    const done = s.for === 'both' ? s.doneBy.length === 2 : s.doneBy.length > 0;
    const target =
      s.for === 'both' ? 'both of you' : `@${s.for === 'plaintiff' ? c.plaintiff : c.defendant}`;
    const status = done
      ? '✅ Completed'
      : `Due ${new Date(s.due).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`;
    return h(
      'div',
      { class: 'fa-saza' },
      h('strong', { text: `⛓️ Saza for ${target}` }),
      h('p', { text: s.task }),
      h('small', { text: status }),
      mine && !s.doneBy.includes(me)
        ? btn('Mark my saza done', () => act('case_saza_done', { id: c.id }))
        : null
    );
  }

  /**
   * One-time appeal form.
   * @param {Object} c - Case.
   * @returns {HTMLElement} Details element.
   */
  function caseAppealBlock(c) {
    const rs = h('textarea', {
      maxlength: 600,
      rows: 3,
      placeholder: 'Why should the judge reconsider?',
    });
    return h(
      'details',
      { class: 'fa-appeal' },
      h('summary', { text: 'Appeal (one time only)' }),
      h(
        'form',
        {
          class: 'fa-form',
          onsubmit: (e) => {
            e.preventDefault();
            act(
              'case_appeal',
              { id: c.id, reason: rs.value },
              '⚖️ The judge is reviewing your appeal…'
            );
          },
        },
        field('Your appeal', rs),
        h('button', { class: 'fa-btn', type: 'submit', text: 'File appeal' })
      )
    );
  }

  /**
   * Everything shown once a verdict exists.
   * @param {Object} c - Case.
   * @returns {Array} Elements.
   */
  function caseJudgedView(c) {
    const v = c.verdict;
    const out = [caseVerdictCard(c, v)];
    if (c.saza) {
      out.push(caseSazaBlock(c));
    }
    out.push(btn('📋 Copy verdict to share', () => caseShareVerdict(c, v), 'fa-alt'));
    if (!c.appeal && !v.refused) {
      out.push(caseAppealBlock(c));
    } else if (c.appeal) {
      out.push(h('p', { class: 'fa-sub', text: `🔁 The appeal by @${c.appeal.by} was heard.` }));
    }
    return out;
  }

  /**
   * Single case page.
   * @param {Object} c - Case.
   * @returns {HTMLElement} Case view.
   */
  function viewCase(c) {
    const out = caseHeaderView(c);
    if (c.status === 'awaiting_defense') {
      out.push(...caseAwaitingDefense(c));
    }
    if (c.status === 'cross_exam') {
      out.push(...caseCrossExam(c));
    }
    if (c.status === 'judged' && c.verdict) {
      out.push(...caseJudgedView(c));
    }
    return h('div', { class: 'fa-case' }, out);
  }

  // ---------- shell ----------
  const badgeEl = h('span', { class: 'fa-badge', hidden: true });
  const launcher = h(
    'button',
    { class: 'fa-launch', type: 'button', 'aria-haspopup': 'dialog', onclick: open },
    '🤝 Friends Court',
    badgeEl
  );
  const closeBtn = h('button', {
    class: 'fa-x',
    type: 'button',
    onclick: close,
    'aria-label': 'Close Friends Court',
    text: '✕',
  });
  const userChip = h('span', { class: 'fa-chip' });
  const logoutBtn = h('button', {
    class: 'fa-link',
    type: 'button',
    text: 'Log out',
    onclick: () => logout(''),
  });
  const tabBtns = [
    ['cases', 'Cases'],
    ['friends', 'Friends'],
    ['file', 'File a case'],
  ].map(([k, label]) => [
    k,
    h('button', {
      type: 'button',
      class: 'fa-tab',
      text: label,
      onclick: () => {
        S.tab = k;
        S.openId = null;
        render();
      },
    }),
  ]);
  const tabs = h(
    'nav',
    { class: 'fa-tabs', 'aria-label': 'Friends Court sections' },
    tabBtns.map((x) => x[1])
  );
  const live = h('p', { class: 'fa-msg', role: 'status', 'aria-live': 'polite' });
  const body = h('div', { class: 'fa-body' });
  const panel = h(
    'div',
    { class: 'fa-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fa-title' },
    h(
      'header',
      { class: 'fa-head' },
      h('h2', { id: 'fa-title', text: '⚖️ Friends Court' }),
      userChip,
      logoutBtn,
      closeBtn
    ),
    tabs,
    live,
    body
  );
  const overlay = h(
    'div',
    {
      class: 'fa-overlay',
      hidden: true,
      onclick: (e) => {
        if (e.target === overlay) {
          close();
        }
      },
    },
    panel
  );

  overlay.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      return close();
    }
    if (e.key !== 'Tab') {
      return;
    }
    const f = [...panel.querySelectorAll('button,input,select,textarea,summary')].filter(
      (x) => !x.disabled && x.offsetParent !== null
    );
    if (!f.length) {
      return;
    }
    const first = f[0],
      last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  /**
   * Paint msg.
   */
  function paintMsg() {
    live.textContent = S.msg || '';
  }
  /**
   * Badge.
   */
  function badge() {
    const n = S.incoming.length + S.cases.filter(myTurn).length;
    badgeEl.textContent = n;
    badgeEl.hidden = !S.token || !n;
  }
  /**
   * Render.
   */
  function render() {
    body.replaceChildren();
    userChip.textContent = S.token ? `@${S.me}` : '';
    logoutBtn.hidden = !S.token;
    tabs.hidden = !S.token;
    tabBtns.forEach(([k, b]) => b.setAttribute('aria-current', S.tab === k ? 'page' : 'false'));
    body.append(
      !S.token
        ? viewAuth()
        : S.tab === 'friends'
          ? viewFriends()
          : S.tab === 'file'
            ? viewFile()
            : viewCases()
    );
    paintMsg();
    badge();
  }
  /**
   * Open.
   */
  function open() {
    lastFocus = document.activeElement;
    overlay.hidden = false;
    document.body.classList.add('fa-lock');
    render();
    if (S.token) {
      refresh()
        .then(render)
        .catch(() => {});
    }
    closeBtn.focus();
  }
  /**
   * Close.
   */
  function close() {
    overlay.hidden = true;
    document.body.classList.remove('fa-lock');
    if (lastFocus && lastFocus.focus) {
      lastFocus.focus();
    }
  }

  /**
   * Tick.
   * @returns {Promise<*>} Resolves when the work is done.
   */
  async function tick() {
    if (S.token && !document.hidden) {
      try {
        const j = await api('state');
        const rest = Object.fromEntries(
          Object.entries(j).filter(([key]) => key !== 'openId' && key !== 'busy')
        );
        const sig = JSON.stringify(rest);
        if (sig !== S.sig) {
          applySnap(j);
          const ae = document.activeElement;
          const typing =
            !overlay.hidden && body.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName);
          if (!overlay.hidden && !typing) {
            render();
          } else {
            badge();
          }
        }
      } catch (e) {
        /* ignore polling errors */
      }
    }
    setTimeout(tick, overlay.hidden ? 30000 : 8000);
  }

  document.body.append(launcher, overlay);
  if (S.token) {
    refresh()
      .then(badge)
      .catch(() => {});
  }
  setTimeout(tick, 8000);
})();
