const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');

test('repository has no stray archives', () => {
  assert.ok(!fs.readdirSync('.').some((f) => f.endsWith('.zip')));
});
test('project documents exist', () => {
  for (const f of [
    'README.md',
    'LICENSE',
    'SECURITY.md',
    'CONTRIBUTING.md',
    'docs/ARCHITECTURE.md',
  ]) {
    assert.ok(fs.existsSync(f), f);
  }
});
test('package.json exposes quality scripts', () => {
  const p = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  for (const s of ['test', 'lint', 'format:check', 'check']) {
    assert.ok(p.scripts[s], s);
  }
});
