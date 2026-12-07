/**
 * RoomCo - Core
 *
 * ES module. Shared helpers are imported explicitly; the only global is the RC progress bus (window.RC).
 */

const $ = (s, r = document) => r.querySelector(s),
  $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem(`hc_${k}`);
      return v ? JSON.parse(v) : d;
    } catch (e) {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(`hc_${k}`, JSON.stringify(v));
    } catch (e) {}
  },
};
export const pick = (a) => a[Math.floor(Math.random() * a.length)];
export const rupee = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

export { $, $$ };
