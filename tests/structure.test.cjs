const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const vm = require('vm');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const html = fs.readFileSync('index.html', 'utf8');
const refs = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+)"/g)].map((m) => m[1]);

test('split assets are referenced and exist', () => {
  assert.ok(refs.length > 0);
  refs.forEach((r) => assert.ok(fs.existsSync(r), r));
});
test('every JS module parses', () => {
  refs
    .filter((r) => r.endsWith('.js'))
    .forEach((r) => {
      const code = fs.readFileSync(r, 'utf8');
      const isModule = new RegExp(`type="module"[^>]*src="/${r}"`).test(html);
      if (!isModule) {
        new vm.Script(code, { filename: r });
        return;
      }
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roomco-'));
      const file = path.join(dir, path.basename(r, '.js') + '.mjs');
      fs.writeFileSync(file, code);
      const res = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
      assert.equal(res.status, 0, r + ': ' + res.stderr);
    });
});
test('no large inline script remains in index.html', () => {
  const sizes = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(
    (m) => m[1].length
  );
  assert.ok(Math.max(0, ...sizes) < 2000);
});
test('no hardcoded API keys in assets', () => {
  refs.forEach((r) => assert.doesNotMatch(fs.readFileSync(r, 'utf8'), /AIza[0-9A-Za-z_-]{30,}/, r));
});
