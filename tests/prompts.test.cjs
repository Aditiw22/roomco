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

test('empty cases are rejected', () => {
  assert.strictEqual(buildPrompt({ type: 'mess' }), null);
  assert.strictEqual(buildPrompt({ type: 'room', sideA: '  ' }), null);
});

test('mood, appeal and photo change the prompt', () => {
  const base = { type: 'room', sideA: 'lights on', charges: ['noise'] };
  assert.match(buildPrompt({ ...base, mood: 'senior' }), /chill final-year senior/);
  assert.match(buildPrompt({ ...base, mood: 'senior', appeal: true }), /APPEAL/);
  assert.match(buildPrompt({ type: 'mess', dish: 'Dal', image: 'x' }), /photo of the actual plate/);
});
