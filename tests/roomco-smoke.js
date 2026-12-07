const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8');
const checks = [
  'messForm',
  'roomForm',
  'messFile',
  'copyLetter',
  'messShame',
  'copyVerdict',
  'appealBtn',
  'roomShame',
  'spinBtn',
  'docketGrid',
  'roomSetup',
  'gateForm',
];
for (const id of checks) {
  assert(html.includes(`id="${id}"`), `Expected feature id missing: ${id}`);
}
for (const feature of ['Mess Court', 'Room Court', 'Wall of Shame', 'Saza Wheel', 'Achievements']) {
  assert(html.includes(feature), `Feature text missing: ${feature}`);
}
assert(fs.existsSync('api/judge.js'), 'Judge API missing');
assert(fs.existsSync('vercel.json'), 'Vercel config missing');
const judge = require('../api/judge.js');
assert.equal(typeof judge, 'function');
const cfg = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
assert(Array.isArray(cfg.headers) && cfg.headers.length > 0, 'Security headers missing');
console.log('RoomCo smoke checks passed.');
