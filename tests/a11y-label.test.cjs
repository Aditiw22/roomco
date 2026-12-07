const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');

test('a11y.js never labels unlabeled controls with a meaningless "action"', () => {
  const src = fs.readFileSync('assets/js/a11y.js', 'utf8');
  assert.doesNotMatch(src, /\|\|\s*'action'/);
  assert.match(src, /aria-label/);
});
