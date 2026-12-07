/**
 * RoomCo - Runtime accessibility enhancements
 *
 * Skip link focus, ARIA labels, keyboard support and live regions.
 */

(function () {
  function init() {
    const d = document;
    d.querySelectorAll('.skip-link').forEach((link) =>
      link.addEventListener('click', (event) => {
        const main = d.querySelector('main');
        if (main) {
          event.preventDefault();
          main.tabIndex = -1;
          main.focus();
        }
      })
    );
    const gate = d.getElementById('gate');
    if (gate) {
      const lock = () =>
        [...d.body.children].forEach((node) => {
          if (node !== gate && node.id !== 'toasts') {
            node.inert = !gate.hidden;
          }
        });
      new MutationObserver(lock).observe(gate, { attributes: true, attributeFilter: ['hidden'] });
      lock();
    }
    const nav = d.querySelector('nav');
    if (nav && !nav.getAttribute('aria-label')) {
      nav.setAttribute('aria-label', 'Primary');
    }
    d.querySelectorAll('button, a, [role="button"]').forEach((el) => {
      const text = (el.textContent || '').replace(/[^\p{L}\p{N}]/gu, '').trim();
      if (!text && !el.getAttribute('aria-label')) {
        const lbl =
          (el.textContent || '').trim() || el.title || (el.id || '').replace(/[-_]+/g, ' ').trim();
        if (lbl) {
          el.setAttribute('aria-label', lbl);
        }
      }
    });
    d.querySelectorAll('[onclick]:not(button):not(a):not(input)').forEach((el) => {
      if (!el.getAttribute('role')) {
        el.setAttribute('role', 'button');
      }
      if (!el.hasAttribute('tabindex')) {
        el.tabIndex = 0;
      }
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          el.click();
        }
      });
    });
    d.querySelectorAll('img:not([alt])').forEach((i) => {
      i.alt = '';
    });
    d.querySelectorAll('input, textarea, select').forEach((el) => {
      if (!el.getAttribute('aria-label') && !el.id) {
        return;
      }
      if (!el.getAttribute('aria-label') && !d.querySelector(`label[for="${el.id}"]`)) {
        el.setAttribute('aria-label', el.placeholder || el.name || el.id);
      }
    });
    if (!d.getElementById('a11y-live')) {
      const l = d.createElement('div');
      l.id = 'a11y-live';
      l.className = 'sr-only';
      l.setAttribute('aria-live', 'polite');
      d.body.appendChild(l);
    }
    new MutationObserver(() => {
      d.querySelectorAll('.verdict, [class*="verdict"]').forEach((v) => {
        if (!v.getAttribute('aria-live')) {
          v.setAttribute('aria-live', 'polite');
        }
      });
    }).observe(d.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
