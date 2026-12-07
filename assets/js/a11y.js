/**
 * RoomCo - Runtime accessibility enhancements
 *
 * Adds skip link, landmarks, ARIA labels, keyboard support and live regions.
 */

(function () {
  function init() {
    var d = document;
    if (!d.documentElement.lang) d.documentElement.lang = 'en-IN';
    if (!d.querySelector('.skip-link')) {
      var a = d.createElement('a');
      a.href = '#main-content';
      a.className = 'skip-link';
      a.textContent = 'Skip to main content';
      d.body.insertBefore(a, d.body.firstChild);
    }
    if (!d.querySelector('main')) {
      var first = d.querySelector('section, .page, #home');
      if (first && first.parentElement) {
        first.parentElement.setAttribute('role', 'main');
        first.parentElement.id = first.parentElement.id || 'main-content';
      }
    } else {
      d.querySelector('main').id = 'main-content';
    }
    var nav = d.querySelector('nav');
    if (nav && !nav.getAttribute('aria-label')) nav.setAttribute('aria-label', 'Primary');
    d.querySelectorAll('button, a, [role="button"]').forEach(function (el) {
      var text = (el.textContent || '').replace(/[^\p{L}\p{N}]/gu, '').trim();
      if (!text && !el.getAttribute('aria-label')) {
        const lbl =
          (el.textContent || '').trim() || el.title || (el.id || '').replace(/[-_]+/g, ' ').trim();
        if (lbl) el.setAttribute('aria-label', lbl);
      }
    });
    d.querySelectorAll('[onclick]:not(button):not(a):not(input)').forEach(function (el) {
      if (!el.getAttribute('role')) el.setAttribute('role', 'button');
      if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          el.click();
        }
      });
    });
    d.querySelectorAll('img:not([alt])').forEach(function (i) {
      i.alt = '';
    });
    d.querySelectorAll('input, textarea, select').forEach(function (el) {
      if (!el.getAttribute('aria-label') && !el.id) return;
      if (!el.getAttribute('aria-label') && !d.querySelector('label[for="' + el.id + '"]'))
        el.setAttribute('aria-label', el.placeholder || el.name || el.id);
    });
    if (!d.getElementById('a11y-live')) {
      var l = d.createElement('div');
      l.id = 'a11y-live';
      l.className = 'sr-only';
      l.setAttribute('aria-live', 'polite');
      d.body.appendChild(l);
    }
    new MutationObserver(function () {
      d.querySelectorAll('.verdict, [class*="verdict"]').forEach(function (v) {
        if (!v.getAttribute('aria-live')) v.setAttribute('aria-live', 'polite');
      });
    }).observe(d.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
