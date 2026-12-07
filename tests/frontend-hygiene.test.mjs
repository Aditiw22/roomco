import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');

test('index.html has no inline event handlers', () => {
  assert.doesNotMatch(read('index.html'), /\son[a-z]+\s*=\s*["']/i);
});

test('every external script is deferred', () => {
  const tags = read('index.html').match(/<script[^>]*\ssrc=[^>]*>/gi) || [];
  assert.ok(tags.length > 0, 'no external scripts found');
  for (const tag of tags) {
    assert.match(tag, /\sdefer(\s|>|=)|type="module"/i, tag);
  }
});

test('CSP keeps script-src limited to self', () => {
  const config = JSON.parse(read('vercel.json'));
  const all = config.headers.flatMap((entry) => entry.headers);
  const csp = all.find((header) => header.key === 'Content-Security-Policy');
  assert.ok(csp, 'CSP header missing');
  assert.match(csp.value, /script-src 'self'(;|$)/);
});
