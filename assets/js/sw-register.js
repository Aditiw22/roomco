// Registered from an external file so the CSP never needs 'unsafe-inline'.
const w = globalThis;
if ('serviceWorker' in w.navigator && w.location.protocol === 'https:') {
  w.addEventListener('load', () => {
    w.navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
