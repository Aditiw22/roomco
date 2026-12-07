'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('README does not point at a different repository', () => {
  assert.ok(!/Aditiw14|Roomcourt2\.0/.test(read('README.md')));
});

test('package.json has license, repository and engines', () => {
  const p = JSON.parse(read('package.json'));
  assert.ok(p.license && p.repository && p.engines);
});

test('no relaxed lint config is shipped', () => {
  assert.equal(fs.existsSync(path.join(root, '.eslint-relaxed.json')), false);
});

test('security policy and example env file exist', () => {
  assert.ok(fs.existsSync(path.join(root, 'SECURITY.md')));
  assert.ok(fs.existsSync(path.join(root, '.env.example')));
});
