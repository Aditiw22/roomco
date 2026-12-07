import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');
const tags = [...html.matchAll(/<script([^>]*)\ssrc="([^"]+)"([^>]*)>/gi)].map((m) => ({
  src: m[2],
  module: /type="module"/i.test(m[1] + m[3]),
}));

test('every local script referenced by index.html exists', () => {
  assert.ok(tags.length > 0, 'no scripts found');
  for (const { src } of tags.filter((t) => t.src.startsWith('/'))) {
    assert.ok(existsSync(path.join(root, src)), `missing file for ${src}`);
  }
});

test('every browser script is valid for the way index.html loads it', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'roomco-'));
  for (const { src, module } of tags.filter((t) => t.src.startsWith('/assets/js/'))) {
    const code = readFileSync(path.join(root, src), 'utf8');
    if (module) {
      const file = path.join(dir, `${path.basename(src, '.js')}.mjs`);
      writeFileSync(file, code);
      const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
      assert.equal(result.status, 0, `${src} is not a valid module: ${result.stderr}`);
    } else {
      assert.doesNotThrow(() => new vm.Script(code, { filename: src }), src);
    }
  }
});
