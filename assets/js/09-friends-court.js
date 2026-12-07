/**
 * RoomCo - Friends Court
 *
 * Online accounts, a friend list and friend-vs-friend cases. A floating button opens a dialog:
 * sign in, add friends, file a case against a friend, answer cases filed against you and read
 * the judge's verdict. Talks to POST /api/social. Everything is rendered with textContent, never
 * innerHTML, so user text cannot inject markup.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'roomco.social';
  const SYNC_MS = 20000;
  const BADGE_MS = 5 * 60 * 1000;
  const CATEGORIES = {
    mess: ['🍛', 'Mess'],
    room: ['🛏️', 'Room'],
    money: ['💸', 'Money'],
    noise: ['🔊', 'Noise'],
    other: ['📌', 'Other'],
  };

  let session = loadSession();
  let data = null;
  let tab = 'cases';
  let authMode = 'login';
  let available = null;
  let busy = false;
  let syncTimer = null;
  let lastBadgeAt = 0;
  let known = new Map();
  const drafts = {
    username: '',
    passcode: '',
    friend: '',
    against: '',
    category: 'mess',
    title: '',
    statement: '',
    defense: {},
  };

  let fab;
  let badgeEl;
  let dialog;
  let statusEl;
  let bodyEl;
  let headerActions;

  /* ---------- small helpers ---------- */

  function loadSession() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      return saved && saved.token && saved.user ? saved : null;
    } catch (e) {
      return null;
    }
  }

  /**
   * Save session.
   */
  function saveSession() {
    try {
      if (session) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch (e) {
      /* private mode: stay signed in for this page only */
    }
  }

  /**
   * El.
   * @param {*} tag - Tag.
   * @param {*} props - Props.
   * @param {...*} children - Children.
   */
  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    Object.keys(props || {}).forEach((name) => {
      const value = props[name];
      if (value === null || value === undefined || value === false) {
        return;
      }
      if (name === 'class') {
        node.className = value;
      } else if (name === 'style') {
        node.style.cssText = value;
      } else if (name.startsWith('on') && typeof value === 'function') {
        node.addEventListener(name.slice(2), value);
      } else {
        node.setAttribute(name, value === true ? '' : value);
      }
    });
    const add = (child) => {
      if (Array.isArray(child)) {
        child.forEach(add);
      } else if (child !== null && child !== undefined && child !== false) {
        node.append(child);
      }
    };
    children.forEach(add);
    return node;
  }

  const formatDate = (ms) =>
    new Date(ms).toLocaleString([], {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  const categoryLabel = (key) => CATEGORIES[key] || CATEGORIES.other;

  /**
   * Set status.
   * @param {string} message - Message.
   * @param {*} kind - Kind.
   */
  function setStatus(message, kind) {
    statusEl.textContent = message || '';
    statusEl.className = `fc-status${kind ? ` fc-${kind}` : ''}`;
  }

  /**
   * Api.
   * @param {*} action - Action.
   * @param {Object} payload - Payload.
   * @returns {Promise<*>} Resolves when the work is done.
   */
  async function api(action, payload) {
    const headers = { 'Content-Type': 'application/json' };
    if (session) {
      headers.Authorization = `Bearer ${session.token}`;
    }
    const response = await fetch('/api/social', {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, ...payload }),
    });
    let result = {};
    try {
      result = await response.json();
    } catch (e) {
      result = {};
    }
    if (response.status === 401 && session && action !== 'login' && action !== 'register') {
      signOut(true);
    }
    if (!response.ok) {
      throw new Error(result.error || 'Something went wrong. Please try again.');
    }
    return result;
  }

  /**
   * Run.
   * @param {*} task - Task.
   * @param {*} successMessage - Success message.
   * @returns {Promise<*>} Resolves when the work is done.
   */
  async function run(task, successMessage) {
    if (busy) {
      return;
    }
    busy = true;
    dialog.setAttribute('aria-busy', 'true');
    setStatus('');
    try {
      await task();
      if (successMessage) {
        setStatus(successMessage, 'ok');
      }
    } catch (e) {
      setStatus(e.message, 'error');
    } finally {
      busy = false;
      dialog.removeAttribute('aria-busy');
    }
  }

  /* ---------- session, sync and badge ---------- */

  function setBadge(count) {
    badgeEl.textContent = count > 0 ? String(count) : '';
    badgeEl.hidden = count <= 0;
    fab.setAttribute(
      'aria-label',
      count > 0 ? `Friends Court, ${count} waiting for you` : 'Friends Court'
    );
  }

  /**
   * Sign out.
   * @param {*} expired - Expired.
   */
  function signOut(expired) {
    session = null;
    data = null;
    known = new Map();
    saveSession();
    stopSync();
    setBadge(0);
    if (dialog) {
      render();
      setStatus(expired ? 'Your session ended. Please sign in again.' : '', expired ? 'error' : '');
    }
  }

  /**
   * Pending for me.
   * @param {Object} state - State.
   */
  function pendingForMe(state) {
    return (
      state.incoming.length +
      state.cases.filter((c) => c.role === 'defendant' && c.status === 'pending').length
    );
  }

  /**
   * Refresh.
   * @returns {Promise<*>} Resolves when the work is done.
   */
  async function refresh() {
    const next = await api('sync');
    const finished = next.cases.filter(
      (c) => c.status === 'judged' && known.has(c.id) && known.get(c.id) !== 'judged'
    );
    known = new Map(next.cases.map((c) => [c.id, c.status]));
    data = next;
    setBadge(pendingForMe(next));
    render();
    if (finished.length) {
      setStatus(`The judge has ruled on "${finished[0].title}".`, 'ok');
    }
  }

  /**
   * Refresh badge.
   * @returns {Promise<*>} Resolves when the work is done.
   */
  async function refreshBadge() {
    if (!session || document.hidden || Date.now() - lastBadgeAt < 60000) {
      return;
    }
    lastBadgeAt = Date.now();
    try {
      const counts = await api('badge');
      setBadge((counts.requests || 0) + (counts.waiting || 0));
    } catch (e) {
      /* the badge is a nicety; ignore failures */
    }
  }

  /**
   * Start sync.
   */
  function startSync() {
    stopSync();
    syncTimer = setInterval(() => {
      if (!document.hidden && !busy) {
        refresh().catch(() => {});
      }
    }, SYNC_MS);
  }

  /**
   * Stop sync.
   */
  function stopSync() {
    clearInterval(syncTimer);
    syncTimer = null;
  }

  /* ---------- rendering ---------- */

  /**
   * Remember which field has focus so a redraw can restore it.
   * @returns {{key: ?string, start: ?number}} Focus info.
   */
  function fcCaptureFocus() {
    const active =
      document.activeElement && dialog.contains(document.activeElement)
        ? document.activeElement
        : null;
    return {
      key: active && active.dataset ? active.dataset.key : null,
      start: active && typeof active.selectionStart === 'number' ? active.selectionStart : null,
    };
  }

  /**
   * Put focus and cursor back after a redraw.
   * @param {{key: ?string, start: ?number}} focus - Focus info.
   */
  function fcRestoreFocus({ key, start }) {
    if (!key) {
      return;
    }
    const again = dialog.querySelector(`[data-key="${key}"]`);
    if (!again) {
      return;
    }
    again.focus();
    if (start !== null && typeof again.setSelectionRange === 'function') {
      again.setSelectionRange(start, start);
    }
  }

  /**
   * Pick the view for the current state.
   * @returns {HTMLElement} View.
   */
  function fcCurrentView() {
    if (available === false) {
      return renderUnavailable();
    }
    return session ? renderMain() : renderAuth();
  }

  /**
   * Redraw the dialog.
   */
  function render() {
    if (!dialog) {
      return;
    }
    const focus = fcCaptureFocus();
    headerActions.replaceChildren(...headerButtons());
    bodyEl.replaceChildren(fcCurrentView());
    fcRestoreFocus(focus);
  }

  /**
   * Header buttons.
   */
  function headerButtons() {
    const buttons = [];
    if (session) {
      buttons.push(
        el(
          'button',
          { type: 'button', class: 'fc-btn fc-ghost', onclick: () => run(refresh, 'Up to date.') },
          'Refresh'
        )
      );
      buttons.push(
        el(
          'button',
          { type: 'button', class: 'fc-btn fc-ghost', onclick: () => signOut(false) },
          'Sign out'
        )
      );
    }
    buttons.push(
      el(
        'button',
        {
          type: 'button',
          class: 'fc-btn fc-ghost',
          'aria-label': 'Close Friends Court',
          onclick: closeDialog,
        },
        '✕'
      )
    );
    return buttons;
  }

  /**
   * Render unavailable.
   */
  function renderUnavailable() {
    return el(
      'p',
      { class: 'fc-note' },
      'Online play is not switched on yet. The site owner needs to connect the database first. Everything else in RoomCo works as usual.'
    );
  }

  /**
   * Field.
   * @param {string} label - Label.
   * @param {string} id - Id.
   * @param {*} control - Control.
   * @param {*} hint - Hint.
   */
  function field(label, id, control, hint) {
    if (hint) {
      control.setAttribute('aria-describedby', `${id}-hint`);
    }
    return el(
      'div',
      { class: 'fc-field' },
      el('label', { for: id }, label),
      control,
      hint ? el('small', { id: `${id}-hint` }, hint) : null
    );
  }

  /**
   * Text input.
   * @param {string} id - Id.
   * @param {string} key - Key.
   * @param {string} type - Type.
   * @param {*} extra - Extra.
   */
  function textInput(id, key, type, extra) {
    return el('input', {
      id,
      type,
      class: 'fc-input',
      'data-key': id,
      value: drafts[key],
      oninput: (e) => (drafts[key] = e.target.value),
      ...extra,
    });
  }

  /**
   * Render auth.
   */
  function renderAuth() {
    const signingUp = authMode === 'register';
    const form = el(
      'form',
      {
        class: 'fc-form',
        onsubmit: (e) => {
          e.preventDefault();
          run(async () => {
            const result = await api(signingUp ? 'register' : 'login', {
              username: drafts.username,
              passcode: drafts.passcode,
            });
            session = { token: result.token, user: result.user };
            saveSession();
            drafts.passcode = '';
            await refresh();
            startSync();
          });
        },
      },
      field(
        'Username',
        'fc-username',
        textInput('fc-username', 'username', 'text', {
          autocomplete: 'username',
          autocapitalize: 'none',
          maxlength: '20',
          required: true,
        }),
        signingUp ? '3-20 letters, numbers or underscores. Friends find you by this.' : null
      ),
      field(
        'Passcode',
        'fc-passcode',
        textInput('fc-passcode', 'passcode', 'password', {
          autocomplete: signingUp ? 'new-password' : 'current-password',
          required: true,
          minlength: signingUp ? '6' : null,
        }),
        signingUp ? 'At least 6 characters. Do not reuse a password from elsewhere.' : null
      ),
      el(
        'button',
        { type: 'submit', class: 'fc-btn fc-primary' },
        signingUp ? 'Create account' : 'Sign in'
      )
    );
    return el(
      'section',
      { class: 'fc-auth' },
      el(
        'p',
        { class: 'fc-note' },
        'Make an online account to add friends and file cases against them. Your RoomCo progress on this device is not affected.'
      ),
      el(
        'div',
        { class: 'fc-switch' },
        el(
          'button',
          {
            type: 'button',
            class: 'fc-link',
            onclick: () => {
              authMode = signingUp ? 'login' : 'register';
              setStatus('');
              render();
            },
          },
          signingUp ? 'Already have an account? Sign in' : 'New here? Create an account'
        )
      ),
      form
    );
  }

  /**
   * Render main.
   */
  function renderMain() {
    if (!data) {
      return el('p', { class: 'fc-note' }, 'Loading…');
    }
    const waiting = data.cases.filter(
      (c) => c.role === 'defendant' && c.status === 'pending'
    ).length;
    const tabs = [
      ['cases', 'Cases', waiting],
      ['friends', 'Friends', data.incoming.length],
      ['file', 'File a case', 0],
    ];
    const tablist = el(
      'div',
      { class: 'fc-tabs', role: 'tablist', 'aria-label': 'Friends Court sections' },
      tabs.map(([id, label, count]) =>
        el(
          'button',
          {
            type: 'button',
            role: 'tab',
            id: `fc-tab-${id}`,
            class: 'fc-tab',
            'data-key': `tab-${id}`,
            'aria-selected': String(tab === id),
            'aria-controls': `fc-panel-${id}`,
            tabindex: tab === id ? '0' : '-1',
            onclick: () => {
              tab = id;
              render();
            },
            onkeydown: (e) => {
              const index = tabs.findIndex((t) => t[0] === id);
              const move = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
              if (!move) {
                return;
              }
              e.preventDefault();
              tab = tabs[(index + move + tabs.length) % tabs.length][0];
              render();
              const next = dialog.querySelector(`#fc-tab-${tab}`);
              if (next) {
                next.focus();
              }
            },
          },
          label,
          count ? el('span', { class: 'fc-count' }, String(count)) : null
        )
      )
    );
    const builders = { cases: renderCases, friends: renderFriends, file: renderFile };
    return el(
      'div',
      { class: 'fc-main' },
      el('p', { class: 'fc-me' }, 'Signed in as ', el('strong', {}, `@${data.user}`)),
      tablist,
      el(
        'div',
        {
          class: 'fc-panel',
          role: 'tabpanel',
          id: `fc-panel-${tab}`,
          'aria-labelledby': `fc-tab-${tab}`,
        },
        builders[tab]()
      )
    );
  }

  /* ----- friends ----- */

  /**
   * Form to send a friend request.
   * @returns {HTMLElement} Form.
   */
  function friendAddForm() {
    return el(
      'form',
      {
        class: 'fc-form fc-inline',
        onsubmit: (e) => {
          e.preventDefault();
          run(async () => {
            const result = await api('friend_request', { to: drafts.friend });
            drafts.friend = '';
            await refresh();
            setStatus(
              result.result === 'friends' ? 'You are now friends!' : 'Friend request sent.',
              'ok'
            );
          });
        },
      },
      field(
        'Add a friend by username',
        'fc-friend',
        textInput('fc-friend', 'friend', 'text', {
          autocapitalize: 'none',
          maxlength: '20',
          required: true,
        })
      ),
      el('button', { type: 'submit', class: 'fc-btn fc-primary' }, 'Send request')
    );
  }

  /**
   * One row in a people list.
   * @param {string} name - Username.
   * @param {*} actions - Action element(s).
   * @returns {HTMLElement} List item.
   */
  function friendPerson(name, actions) {
    return el(
      'li',
      { class: 'fc-row' },
      el('span', { class: 'fc-name' }, `@${name}`),
      el('span', { class: 'fc-actions' }, actions)
    );
  }

  /**
   * Button that calls the API and refreshes.
   * @param {{text: string, label: string}} label - Visible text and aria-label.
   * @param {string} action - API action.
   * @param {Object} payload - API payload.
   * @param {string} message - Status message.
   * @param {string} [cls] - Extra button class.
   * @returns {HTMLElement} Button.
   */
  function friendAction(label, action, payload, message, cls) {
    return el(
      'button',
      {
        type: 'button',
        class: `fc-btn ${cls || 'fc-ghost'}`,
        'aria-label': label.label,
        onclick: () =>
          run(async () => {
            await api(action, payload);
            await refresh();
          }, message),
      },
      label.text
    );
  }

  /**
   * Button that opens the case form against a friend.
   * @param {string} n - Username.
   * @returns {HTMLElement} Button.
   */
  function friendFileCaseButton(n) {
    return el(
      'button',
      {
        type: 'button',
        class: 'fc-btn fc-primary',
        'aria-label': `File a case against ${n}`,
        onclick: () => {
          drafts.against = n;
          tab = 'file';
          render();
          const t = dialog.querySelector('#fc-title-input');
          if (t) {
            t.focus();
          }
        },
      },
      'File case'
    );
  }

  /**
   * Titled list section, or null when empty.
   * @param {string} heading - Section heading.
   * @param {string[]} names - Usernames.
   * @param {Function} rowActions - Maps a username to its action element(s).
   * @returns {HTMLElement|null} Section or null.
   */
  function friendListSection(heading, names, rowActions) {
    if (!names.length) {
      return null;
    }
    return el(
      'section',
      {},
      el('h3', {}, heading),
      el(
        'ul',
        { class: 'fc-list' },
        names.map((n) => friendPerson(n, rowActions(n)))
      )
    );
  }

  /**
   * Current friends section.
   * @returns {HTMLElement} Section.
   */
  function friendsSection() {
    const body = data.friends.length
      ? el(
          'ul',
          { class: 'fc-list' },
          data.friends.map((n) =>
            friendPerson(n, [
              friendFileCaseButton(n),
              friendAction(
                { text: 'Remove', label: `Remove ${n} from friends` },
                'friend_remove',
                { user: n },
                `Removed @${n}.`
              ),
            ])
          )
        )
      : el(
          'p',
          { class: 'fc-note' },
          'No friends yet. Ask a friend for their username and send them a request.'
        );
    return el('section', {}, el('h3', {}, 'Your friends'), body);
  }

  /**
   * Friends tab.
   * @returns {HTMLElement} Tab content.
   */
  function renderFriends() {
    const incoming = friendListSection('Requests for you', data.incoming, (n) => [
      friendAction(
        { text: 'Accept', label: `Accept request from ${n}` },
        'friend_accept',
        { from: n },
        `You are now friends with @${n}.`,
        'fc-primary'
      ),
      friendAction(
        { text: 'Decline', label: `Decline request from ${n}` },
        'friend_decline',
        { from: n },
        'Request declined.'
      ),
    ]);
    const outgoing = friendListSection('Waiting for them to accept', data.outgoing, (n) =>
      friendAction(
        { text: 'Cancel', label: `Cancel request to ${n}` },
        'friend_cancel',
        { to: n },
        'Request cancelled.'
      )
    );
    return el('div', {}, friendAddForm(), incoming, outgoing, friendsSection());
  }

  /* ----- filing ----- */

  function renderFile() {
    if (!data.friends.length) {
      return el(
        'p',
        { class: 'fc-note' },
        'You can only file a case against a friend. Add one in the Friends tab first.'
      );
    }
    if (!data.friends.includes(drafts.against)) {
      drafts.against = data.friends[0];
    }
    const against = el(
      'select',
      {
        id: 'fc-against',
        class: 'fc-input',
        'data-key': 'fc-against',
        onchange: (e) => (drafts.against = e.target.value),
      },
      data.friends.map((n) => el('option', { value: n, selected: n === drafts.against }, `@${n}`))
    );
    const category = el(
      'select',
      {
        id: 'fc-category',
        class: 'fc-input',
        'data-key': 'fc-category',
        onchange: (e) => (drafts.category = e.target.value),
      },
      Object.keys(CATEGORIES).map((k) =>
        el('option', { value: k, selected: k === drafts.category }, CATEGORIES[k][1])
      )
    );
    const statement = el('textarea', {
      id: 'fc-statement',
      class: 'fc-input',
      rows: '5',
      maxlength: '1000',
      required: true,
      'data-key': 'fc-statement',
      oninput: (e) => (drafts.statement = e.target.value),
    });
    statement.value = drafts.statement;
    return el(
      'form',
      {
        class: 'fc-form',
        onsubmit: (e) => {
          e.preventDefault();
          run(async () => {
            await api('case_file', {
              against: drafts.against,
              category: drafts.category,
              title: drafts.title,
              statement: drafts.statement,
            });
            drafts.title = '';
            drafts.statement = '';
            tab = 'cases';
            await refresh();
            setStatus(`Case filed. @${drafts.against} has been notified to respond.`, 'ok');
          });
        },
      },
      field('Against', 'fc-against', against),
      field('What is it about?', 'fc-category', category),
      field(
        'Short title',
        'fc-title-input',
        textInput('fc-title-input', 'title', 'text', { maxlength: '100', required: true })
      ),
      field(
        'What happened?',
        'fc-statement',
        statement,
        'Be honest and specific. The other person gets to answer, then the judge rules.'
      ),
      el('button', { type: 'submit', class: 'fc-btn fc-primary' }, 'File case')
    );
  }

  /* ----- cases ----- */

  function renderCases() {
    if (!data.cases.length) {
      return el(
        'p',
        { class: 'fc-note' },
        'No cases yet. File one against a friend, or wait for the drama to arrive.'
      );
    }
    return el('ul', { class: 'fc-cases' }, data.cases.map(renderCase));
  }

  /**
   * Render case.
   * @param {*} c - C.
   */
  function renderCase(c) {
    const [emoji, label] = categoryLabel(c.category);
    const who = c.role === 'claimant' ? `You vs @${c.other}` : `@${c.other} vs you`;
    const statusText =
      { pending: 'Waiting for defence', judged: 'Judged', withdrawn: 'Withdrawn' }[c.status] ||
      c.status;
    return el(
      'li',
      { class: `fc-case fc-${c.status}` },
      el('h3', {}, el('span', { 'aria-hidden': 'true' }, `${emoji} `), c.title),
      el('p', { class: 'fc-meta' }, `${who} · ${label} · ${formatDate(c.created)} · ${statusText}`),
      el(
        'blockquote',
        {},
        el('strong', {}, `${c.role === 'claimant' ? 'Your side' : `@${c.other} says`}: `),
        c.statement
      ),
      c.defense
        ? el(
            'blockquote',
            {},
            el(
              'strong',
              {},
              `${c.role === 'defendant' ? 'Your defence' : `@${c.other} replied`}: `
            ),
            c.defense
          )
        : null,
      c.verdict ? renderVerdict(c) : null,
      renderCaseActions(c)
    );
  }

  /**
   * Render case actions.
   * @param {*} c - C.
   */
  function renderCaseActions(c) {
    if (c.status !== 'pending') {
      return null;
    }
    if (c.role === 'defendant') {
      const area = el('textarea', {
        id: `fc-defense-${c.id}`,
        class: 'fc-input',
        rows: '4',
        maxlength: '1000',
        required: true,
        'data-key': `fc-defense-${c.id}`,
        oninput: (e) => (drafts.defense[c.id] = e.target.value),
      });
      area.value = drafts.defense[c.id] || '';
      return el(
        'form',
        {
          class: 'fc-form',
          onsubmit: (e) => {
            e.preventDefault();
            run(async () => {
              await api('case_respond', { id: c.id, defense: drafts.defense[c.id] || '' });
              delete drafts.defense[c.id];
              await refresh();
            }, 'Defence filed. The judge has ruled.');
          },
        },
        field('Your side of the story', `fc-defense-${c.id}`, area),
        el('button', { type: 'submit', class: 'fc-btn fc-primary' }, 'Submit defence')
      );
    }
    return el(
      'div',
      { class: 'fc-actions' },
      el('p', { class: 'fc-note' }, `Waiting for @${c.other} to respond.`),
      c.canDefault
        ? el(
            'button',
            {
              type: 'button',
              class: 'fc-btn fc-primary',
              onclick: () =>
                run(async () => {
                  await api('case_default', { id: c.id });
                  await refresh();
                }, 'The judge ruled without a reply.'),
            },
            'Judge without their reply'
          )
        : null,
      el(
        'button',
        {
          type: 'button',
          class: 'fc-btn fc-ghost',
          onclick: () =>
            run(async () => {
              await api('case_withdraw', { id: c.id });
              await refresh();
            }, 'Case withdrawn.'),
        },
        'Withdraw case'
      )
    );
  }

  /**
   * Render verdict.
   * @param {*} c - C.
   */
  function renderVerdict(c) {
    const v = c.verdict;
    const claimant = c.role === 'claimant' ? 'You' : `@${c.other}`;
    const defendant = c.role === 'defendant' ? 'You' : `@${c.other}`;
    const summary = `${claimant} ${v.claimantBlame}% to blame, ${defendant} ${v.defendantBlame}%.`;
    return el(
      'div',
      { class: 'fc-verdict' },
      el('h4', {}, '⚖️ Verdict'),
      el(
        'div',
        { class: 'fc-blame', role: 'img', 'aria-label': summary },
        el('span', { class: 'fc-blame-a', style: `width:${v.claimantBlame}%` }),
        el('span', { class: 'fc-blame-b', style: `width:${v.defendantBlame}%` })
      ),
      el('p', { class: 'fc-meta' }, summary),
      el('p', {}, v.summary),
      v.ruling ? el('p', {}, el('strong', {}, 'Ruling: '), v.ruling) : null,
      v.punishment ? el('p', {}, el('strong', {}, 'Saza: '), v.punishment) : null,
      v.funLine ? el('p', { class: 'fc-fun' }, v.funLine) : null,
      v.safetyNote ? el('p', { class: 'fc-note', role: 'note' }, v.safetyNote) : null,
      v.source === 'offline'
        ? el(
            'p',
            { class: 'fc-meta' },
            'The AI judge was unavailable, so this is a standard ruling.'
          )
        : null,
      c.defaulted
        ? el('p', { class: 'fc-meta' }, 'Judged in absentia: no defence was filed.')
        : null
    );
  }

  /* ---------- dialog lifecycle ---------- */

  async function openDialog() {
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    render();
    await run(async () => {
      if (available === null) {
        available = Boolean((await api('status')).configured);
      }
      render();
      if (available && session) {
        await refresh();
        startSync();
      }
    });
  }

  /**
   * Close dialog.
   */
  function closeDialog() {
    stopSync();
    if (typeof dialog.close === 'function') {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
    }
    fab.focus();
  }

  /**
   * Build.
   */
  function build() {
    badgeEl = el('span', { class: 'fc-fab-badge', hidden: true, 'aria-hidden': 'true' });
    fab = el(
      'button',
      { type: 'button', class: 'fc-fab', 'aria-haspopup': 'dialog', onclick: openDialog },
      el('span', { 'aria-hidden': 'true' }, '⚖️ '),
      'Friends Court',
      badgeEl
    );
    statusEl = el('p', { class: 'fc-status', role: 'status', 'aria-live': 'polite' });
    bodyEl = el('div', { class: 'fc-body' });
    headerActions = el('div', { class: 'fc-header-actions' });
    dialog = el(
      'dialog',
      { class: 'fc-dialog', 'aria-labelledby': 'fc-heading' },
      el(
        'div',
        { class: 'fc-header' },
        el('h2', { id: 'fc-heading' }, '⚖️ Friends Court'),
        headerActions
      ),
      statusEl,
      bodyEl
    );
    dialog.addEventListener('close', stopSync);
    document.body.append(fab, dialog);
    setBadge(0);
    if (session) {
      setTimeout(refreshBadge, 1500);
    }
    window.addEventListener('focus', refreshBadge);
    document.addEventListener('visibilitychange', refreshBadge);
    setInterval(refreshBadge, BADGE_MS);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
})();
