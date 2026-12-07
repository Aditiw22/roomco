const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');

const src = fs.readFileSync('api/judge.js', 'utf8');

test('judge sanitizes the body after the guard and before calling the model', () => {
  const g = src.indexOf('guard(req, res');
  const s = src.indexOf('sanitizeDeep(req.body');
  const f = src.indexOf('fetch(');
  assert.ok(g >= 0 && s > g && f > s);
});
