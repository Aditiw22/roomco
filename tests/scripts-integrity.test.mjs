import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('every local script referenced by index.html exists', () => {
  const html = readFileSync(path.join(root, 'index.html'), 'utf8');
  const sources = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/gi)].map((m) => m[1]);
  assert.ok(sources.length > 0, 'no scripts found');
  for (const src of sources.filter((s) => s.startsWith('/'))) {
    assert.ok(existsSync(path.join(root, src)), `missing file for ${src}`);
  }
});

test('every browser script parses as a classic script', () => {
  const dir = path.join(root, 'assets', 'js');
  const files = readdirSync(dir).filter((name) => name.endsWith('.js'));
  assert.ok(files.length > 0, 'no browser scripts found');
  for (const name of files) {
    const code = readFileSync(path.join(dir, name), 'utf8');
    assert.doesNotThrow(() => new vm.Script(code, { filename: name }), name);
  }
});
