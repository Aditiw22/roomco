import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');

test('README does not reference another repository', () => {
  const readme = read('README.md');
  assert.ok(!readme.includes('Aditiw14'), 'stale repo owner in README');
  assert.ok(!readme.includes('Roomcourt2.0'), 'stale repo name in README');
});

test('.env.example documents the required variables', () => {
  const env = read('.env.example');
  for (const key of ['GEMINI_API_KEY', 'AUTH_SECRET']) {
    assert.ok(env.includes(key), `${key} missing from .env.example`);
  }
});
