/**
 * RoomCo - Core
 *
 * Part of the browser app. Scripts in this folder load in numeric order (see index.html)
 * and share one global scope, so later files can use functions declared in earlier ones.
 */

const $ = (s, r = document) => r.querySelector(s),
  $$ = (s, r = document) => [...r.querySelectorAll(s)];
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem('hc_' + k);
      return v ? JSON.parse(v) : d;
    } catch (e) {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('hc_' + k, JSON.stringify(v));
    } catch (e) {}
  },
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rupee = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
