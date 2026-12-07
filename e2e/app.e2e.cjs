const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
let server;
let browser;
let page;
const errors = [];

test.before(async () => {
  server = http.createServer((req, res) => {
    const name = req.url.split('?')[0];
    const file = path.join(root, name === '/' ? 'index.html' : name);
    if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'text/plain' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  browser = await chromium.launch();
  page = await browser.newPage({ serviceWorkers: 'block', reducedMotion: 'reduce' });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.fill('#gName', 'Test');
  await page.fill('#gRoom', '1');
  await page.fill('#gHostel', 'A');
  await page.fill('#gPin', '1234');
  await page.click('#gateGo');
  await page.locator('#gate').waitFor({ state: 'hidden' });
});

test.after(async () => {
  await browser?.close();
  server?.close();
});

const waitForText = (selector, text) =>
  page.locator(selector, { hasText: text }).waitFor({ timeout: 10000 });

test('Mess Court gives a verdict', async () => {
  await page.click('.tab[href="#mess"]');
  await page.click('#messGo');
  await waitForText('#mvEx', 'Offline verdict');
});

test('Room Court gives a verdict', async () => {
  await page.click('.tab[href="#room"]');
  await page.click('#roomGo');
  await waitForText('#rvEx', 'Offline verdict');
});

test('skip link focuses main without changing the page', async () => {
  await page.locator('.skip-link').focus();
  await page.keyboard.press('Enter');
  assert.strictEqual(await page.evaluate(() => document.activeElement.tagName), 'MAIN');
  assert.strictEqual(await page.evaluate(() => location.hash), '#room');
});

test('there is exactly one Friends Court and it opens', async () => {
  const launchers = page.locator('button, a', { hasText: 'Friends Court' });
  assert.strictEqual(await launchers.count(), 1);
  await launchers.click();
  await page.locator('dialog.fc-dialog[open]').waitFor();
  assert.deepStrictEqual(errors, []);
});
