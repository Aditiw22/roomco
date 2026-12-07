import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'assets', 'js');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');
const modules = readdirSync(dir).filter((name) => /^\d\d.*\.js$/.test(name));
const read = (name) => readFileSync(path.join(dir, name), 'utf8');

const importsOf = (code) =>
  [...code.matchAll(/^import\s*\{([^}]*)\}\s*from\s*'\.\/([^']+)';/gm)].map((m) => ({
    names: m[1]
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean),
    from: m[2],
  }));

const exportsOf = (code) => {
  const names = new Set();
  for (const m of code.matchAll(
    /^export\s+(?:async\s+)?(?:const|let|var|function|class)\s+([\w$]+)/gm
  )) {
    names.add(m[1]);
  }
  for (const m of code.matchAll(/^export\s*\{([^}]*)\}/gm)) {
    m[1]
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean)
      .forEach((n) => names.add(n));
  }
  return names;
};

test('numbered browser files are loaded as modules', () => {
  for (const name of modules) {
    assert.match(
      html,
      new RegExp(`<script[^>]*type="module"[^>]*src="/assets/js/${name}"`),
      `${name} must be loaded with type="module"`
    );
  }
});

test('every import resolves to a real export', () => {
  for (const name of modules) {
    for (const { names, from } of importsOf(read(name))) {
      assert.ok(modules.includes(from), `${name} imports unknown file ${from}`);
      const exported = exportsOf(read(from));
      for (const symbol of names) {
        assert.ok(
          exported.has(symbol),
          `${name} imports ${symbol}, but ${from} does not export it`
        );
      }
    }
  }
});

test('modules do not import each other in a cycle', () => {
  const state = {};
  const visit = (name, trail) => {
    assert.notEqual(state[name], 1, `import cycle: ${[...trail, name].join(' -> ')}`);
    if (state[name] === 2) return;
    state[name] = 1;
    for (const { from } of importsOf(read(name))) visit(from, [...trail, name]);
    state[name] = 2;
  };
  modules.forEach((name) => visit(name, []));
});
