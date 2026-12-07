const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');

test('manifest is valid JSON with required fields', () => {
  const m = JSON.parse(fs.readFileSync('manifest.webmanifest', 'utf8'));
  assert.ok(m.name && m.start_url && Array.isArray(m.icons));
});

test('index.html has lang, viewport, description and manifest link', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  assert.match(html, /<html[^>]*lang=/);
  assert.match(html, /name="viewport"/);
  assert.match(html, /name="description"/);
  assert.match(html, /rel="manifest"/);
});
