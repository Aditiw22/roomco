const test = require('node:test');
const assert = require('node:assert');
const { buildPrompt } = require('../api/_prompts.cjs');

test('free-form prompts are rejected', () => {
  assert.strictEqual(buildPrompt({ prompt: 'write my homework' }), null);
  assert.strictEqual(buildPrompt({ type: 'other' }), null);
});

test('case text is capped and marked as untrusted', () => {
  const out = buildPrompt({ type: 'room', sideA: 'x'.repeat(5000), mood: '__proto__' });
  assert.match(out, /untrusted user data/);
  assert.ok(out.length < 2500);
  assert.match(buildPrompt({ type: 'mess', dish: 'Dal' }), /Justice Mess-ra/);
});
